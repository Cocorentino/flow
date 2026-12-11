import { type FlowRecord } from '../domain/model';
import { db, type FlowDB, type Pending } from './db';

export type PushResult = { status: 'ok' | 'conflict'; record: FlowRecord | null };
export interface SyncTransport {
  push(op: Pending): Promise<PushResult>;
  pull(): Promise<FlowRecord[]>;
}
export async function syncOnce(scope: string, transport: SyncTransport, database: FlowDB = db) {
  if (scope === 'local') return;
  const ops = await database.outbox.where('scope').equals(scope).toArray();
  for (const op of ops) {
    const result = await transport.push(op); // A network failure leaves the operation durable, with its same idempotency key.
    await database.transaction('rw', database.records, database.outbox, database.conflicts, async () => {
      const latest = await database.outbox.get([scope, op.id]);
      if (!latest) return;
      if (result.status === 'conflict') {
        await database.conflicts.put({ scope, id: op.id, local: latest.record, remote: result.record });
        await database.outbox.delete([scope, op.id]);
      } else if (result.record) {
        if (latest.opId === op.opId) {
          await database.records.put({ scope, id: op.id, record: result.record });
          await database.outbox.delete([scope, op.id]);
        } else {
          // The user edited during the request: acknowledge only the old revision, keep the new content queued.
          const record = { ...latest.record, revision: result.record.revision };
          await database.records.put({ scope, id: op.id, record });
          await database.outbox.put({ ...latest, record, baseRevision: result.record.revision });
        }
      }
    });
  }
  const remote = await transport.pull();
  await database.transaction('rw', database.records, database.outbox, database.conflicts, async () => {
    for (const record of remote) {
      if (record.kind === 'health') continue;
      const key: [string, string] = [scope, record.id];
      if (!(await database.outbox.get(key)) && !(await database.conflicts.get(key))) {
        const local = await database.records.get(key);
        if (!local || local.record.revision <= record.revision)
          await database.records.put({ scope, id: record.id, record });
      }
    }
  });
}
