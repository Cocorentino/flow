import Dexie, { type Table } from 'dexie';
import { type FlowRecord, recordSchema } from '../domain/model';
import { initialRecords, normalizeTaskSteps, parseArchive } from '../domain/logic';

export interface Stored {
  scope: string;
  id: string;
  record: FlowRecord;
}
export interface Pending {
  scope: string;
  id: string;
  opId: string;
  baseRevision: number;
  record: FlowRecord;
}
export interface Conflict {
  scope: string;
  id: string;
  local: FlowRecord;
  remote: FlowRecord | null;
}
export class FlowDB extends Dexie {
  records!: Table<Stored, [string, string]>;
  outbox!: Table<Pending, [string, string]>;
  conflicts!: Table<Conflict, [string, string]>;
  backups!: Table<{ id?: number; scope: string; at: string; json: string }, number>;
  constructor(name = 'maribor-flow-v1') {
    super(name);
    this.version(1).stores({
      records: '[scope+id], scope',
      outbox: '[scope+id], scope',
      conflicts: '[scope+id], scope',
      backups: '++id, scope',
    });
  }
}
export const db = new FlowDB();
export async function readRecords(scope: string, database = db) {
  return (await database.records.where('scope').equals(scope).toArray()).map((r) => r.record);
}
export async function saveRecord(scope: string, input: FlowRecord, database = db) {
  const record = recordSchema.parse(input.kind === 'task' ? normalizeTaskSteps(input) : input) as FlowRecord;
  // Synchronous write-ahead journal survives a reload before IndexedDB commits.
  const journalKey = `flow-journal:${scope}:${record.id}`;
  const journal = JSON.stringify(record);
  const needsJournal = database === db && typeof localStorage !== 'undefined' && !Dexie.currentTransaction;
  if (needsJournal) localStorage.setItem(journalKey, journal);
  await database.transaction('rw', database.records, database.outbox, database.conflicts, async () => {
    if (await database.conflicts.get([scope, record.id])) {
      if (needsJournal) localStorage.removeItem(journalKey);
      throw new Error('Résolvez d’abord le conflit de cet élément dans Réglages.');
    }
    const old = await database.records.get([scope, record.id]);
    record.revision = old?.record.revision ?? 0;
    record.updatedAt = new Date().toISOString();
    await database.records.put({ scope, id: record.id, record });
    if (scope !== 'local' && record.kind !== 'health')
      await database.outbox.put({
        scope,
        id: record.id,
        opId: crypto.randomUUID(),
        baseRevision: record.revision,
        record,
      });
  });
  if (needsJournal && localStorage.getItem(journalKey) === journal) localStorage.removeItem(journalKey);
}
export async function saveBatch(scope: string, inputs: FlowRecord[], database = db) {
  const records = inputs.map((r) => recordSchema.parse(r) as FlowRecord);
  const key = `flow-batch:${scope}:${crypto.randomUUID()}`;
  if (database === db) localStorage.setItem(key, JSON.stringify(records));
  try {
    await database.transaction('rw', database.records, database.outbox, database.conflicts, async () => {
      for (const record of records) await saveRecord(scope, record, database);
    });
  } catch (error) {
    // A known conflict is a rejected operation, not a power loss; do not replay it automatically.
    if (database === db && error instanceof Error && error.message.startsWith('Résolvez'))
      localStorage.removeItem(key);
    throw error;
  }
  if (database === db) localStorage.removeItem(key);
}
export async function recoverJournal(scope: string) {
  for (const key of Object.keys(localStorage).filter((k) => k.startsWith(`flow-batch:${scope}:`))) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows)) throw new Error('Journal invalide');
    await saveBatch(scope, rows);
    localStorage.removeItem(key);
  }
  const prefix = `flow-journal:${scope}:`;
  for (const key of Object.keys(localStorage).filter((k) => k.startsWith(prefix))) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const record = recordSchema.parse(JSON.parse(raw)) as FlowRecord;
    await saveRecord(scope, record);
  }
}
export async function seedLocal(database = db) {
  await database.transaction('rw', database.records, async () => {
    if (!(await database.records.where('scope').equals('local').count()))
      await database.records.bulkPut(
        initialRecords().map((record) => ({ scope: 'local', id: record.id, record })),
      );
  });
}
export async function createBackup(scope: string, database = db) {
  const records = await readRecords(scope, database);
  await database.backups.add({
    scope,
    at: new Date().toISOString(),
    json: JSON.stringify({ app: 'flow', version: 1, exportedAt: new Date().toISOString(), records }),
  });
  const old = await database.backups.where('scope').equals(scope).sortBy('id');
  await database.backups.bulkDelete(old.slice(0, -5).map((b) => b.id!));
}
export async function importArchive(scope: string, raw: string, database = db) {
  const archive = parseArchive(raw);
  // Validation finishes before the first write; the pre-import backup is kept locally.
  await createBackup(scope, database);
  await database.transaction('rw', database.records, database.outbox, database.conflicts, async () => {
    for (const r of archive.records) await saveRecord(scope, r as FlowRecord, database);
  });
  return archive.records.length;
}
export async function resolveConflict(scope: string, id: string, choice: 'local' | 'remote', database = db) {
  await database.transaction('rw', database.records, database.outbox, database.conflicts, async () => {
    const conflict = await database.conflicts.get([scope, id]);
    if (!conflict) return;
    await database.conflicts.delete([scope, id]);
    if (choice === 'remote') {
      if (conflict.remote) await database.records.put({ scope, id, record: conflict.remote });
      else await database.records.delete([scope, id]);
      await database.outbox.delete([scope, id]);
    } else {
      const record = { ...conflict.local, revision: conflict.remote?.revision ?? 0 };
      await database.records.put({ scope, id, record });
      await saveRecord(scope, record, database);
    }
  });
}
