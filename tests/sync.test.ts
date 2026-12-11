import 'fake-indexeddb/auto';
import { afterEach, describe, it, expect } from 'vitest';
import { FlowDB, readRecords, saveRecord, saveBatch, importArchive, resolveConflict } from '../src/data/db';
import { syncOnce, type SyncTransport } from '../src/data/sync';
import { makeRecord, type FlowRecord } from '../src/domain/model';
import { exportArchive } from '../src/domain/logic';
const databases: FlowDB[] = [];
function setup() {
  const db = new FlowDB('test-' + crypto.randomUUID());
  databases.push(db);
  return db;
}
const task = () =>
  makeRecord('task', {
    title: 'Vaisselle',
    category: 'Studio',
    priority: 'Douce',
    due: '',
    repeat: 'none',
    reminder: '',
    doneDates: [],
    subtasks: [],
    created: '2026-11-06',
  });
afterEach(async () => {
  for (const db of databases) await db.delete();
  databases.length = 0;
});
describe('Synchronisation durable', () => {
  it('enregistre les achats et le stock ensemble, ou annule tout en cas de conflit', async () => {
    const database = setup(),
      a = task(),
      b = task();
    await saveRecord('user:a', a, database);
    await database.conflicts.put({ scope: 'user:a', id: b.id, local: b, remote: null });
    await expect(
      saveBatch('user:a', [{ ...a, data: { ...a.data, title: 'Ne pas appliquer' } }, b], database),
    ).rejects.toThrow();
    expect((await readRecords('user:a', database))[0].data).toMatchObject({ title: 'Vaisselle' });
    expect(await database.records.count()).toBe(1);
  });
  it('propage les suppressions sans écraser une modification locale en attente', async () => {
    const database = setup(),
      first = task(),
      second = task();
    await saveRecord('user:a', first, database);
    await saveRecord('user:a', second, database);
    await database.outbox.delete(['user:a', first.id]);
    await syncOnce(
      'user:a',
      {
        async push(op) {
          return { status: 'ok', record: { ...op.record, revision: 1 } };
        },
        async pull() {
          return [
            { ...first, deleted: true, revision: 2 },
            { ...second, revision: 1 },
          ];
        },
      },
      database,
    );
    expect((await readRecords('user:a', database)).find((r) => r.id === first.id)?.deleted).toBe(true);
    expect((await readRecords('user:a', database)).find((r) => r.id === second.id)?.deleted).toBe(false);
  });
  it('isole les comptes et conserve les prises de traitement uniquement en local', async () => {
    const db = setup();
    await saveRecord('user:a', task(), db);
    await saveRecord(
      'user:a',
      makeRecord('health', { date: '2026-11-06', taken: true, time: '08:00', note: '' }),
      db,
    );
    expect(await readRecords('user:b', db)).toEqual([]);
    expect(await db.outbox.count()).toBe(1);
  });
  it('conserve la même clé après une panne puis rejoue sans doublon', async () => {
    const db = setup(),
      r = task();
    await saveRecord('user:a', r, db);
    const op = (await db.outbox.toArray())[0];
    let fail = true;
    const received = new Map<string, FlowRecord>();
    let writes = 0;
    const transport: SyncTransport = {
      async push(p) {
        if (!received.has(p.opId)) {
          writes++;
          received.set(p.opId, { ...p.record, revision: 1 });
        }
        if (fail) {
          fail = false;
          throw new Error('ack lost');
        }
        return { status: 'ok', record: received.get(p.opId)! };
      },
      async pull() {
        return [...received.values()];
      },
    };
    await expect(syncOnce('user:a', transport, db)).rejects.toThrow();
    expect((await db.outbox.toArray())[0].opId).toBe(op.opId);
    await syncOnce('user:a', transport, db);
    expect(writes).toBe(1);
    expect(await db.outbox.count()).toBe(0);
    expect((await readRecords('user:a', db))[0].revision).toBe(1);
  });
  it('préserve une modification faite pendant la requête', async () => {
    const db = setup(),
      r = task();
    await saveRecord('user:a', r, db);
    const transport: SyncTransport = {
      async push(p) {
        await saveRecord('user:a', { ...r, data: { ...r.data, title: 'Nouvelle idée' } }, db);
        return { status: 'ok', record: { ...p.record, revision: 1 } };
      },
      async pull() {
        return [{ ...r, revision: 1 }];
      },
    };
    await syncOnce('user:a', transport, db);
    const pending = (await db.outbox.toArray())[0];
    expect(pending.record.data).toMatchObject({ title: 'Nouvelle idée' });
    expect(pending.baseRevision).toBe(1);
  });
  it('conserve les deux versions d’un conflit et résout explicitement', async () => {
    const db = setup(),
      r = task(),
      remote = { ...r, revision: 2, data: { ...r.data, title: 'Autre appareil' } };
    await saveRecord('user:a', r, db);
    await syncOnce(
      'user:a',
      {
        async push() {
          return { status: 'conflict', record: remote };
        },
        async pull() {
          return [remote];
        },
      },
      db,
    );
    expect(await db.conflicts.count()).toBe(1);
    expect((await readRecords('user:a', db))[0].data).toMatchObject({ title: 'Vaisselle' });
    await resolveConflict('user:a', r.id, 'local', db);
    expect((await db.outbox.toArray())[0].baseRevision).toBe(2);
    expect(await db.conflicts.count()).toBe(0);
  });
  it('sauvegarde avant import et rejette un import invalide sans mutation', async () => {
    const db = setup(),
      r = task();
    await saveRecord('local', r, db);
    await expect(importArchive('local', '{}', db)).rejects.toThrow();
    expect(await db.backups.count()).toBe(0);
    await importArchive('local', exportArchive([{ ...r, data: { ...r.data, title: 'Importée' } }]), db);
    expect(await db.backups.count()).toBe(1);
    expect((await readRecords('local', db))[0].data).toMatchObject({ title: 'Importée' });
  });
});
