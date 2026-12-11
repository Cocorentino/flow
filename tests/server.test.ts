import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { initialRecords } from '../src/domain/logic';
import { type FlowRecord } from '../src/domain/model';
import { makeRecord } from '../src/domain/model';
import { parseRemote } from '../src/data/cloud';
let db: PGlite;
const owner = '11111111-1111-4111-8111-111111111111',
  mother = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';
async function login(id: string, role = 'authenticated') {
  await db.exec(`reset role;set role ${role}`);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
async function call<T = unknown>(fn: string, args: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, T>>(
    `select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as result`,
    args,
  );
  return r.rows[0].result;
}
async function push(r: FlowRecord, base = 0, op = crypto.randomUUID()) {
  return call<{ status: string; record: { revision: number } }>('sync_push', [
    op,
    r.id,
    r.kind,
    r.data,
    r.deleted,
    base,
  ]);
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;",
  );
  for (const id of [owner, mother, outsider]) await db.query('insert into auth.users(id) values($1)', [id]);
  for (const file of (await readdir('supabase/migrations')).filter((f) => f.endsWith('.sql')).sort())
    await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
});
afterAll(async () => {
  await db?.close();
});
describe.sequential('PostgreSQL réel : RLS, synchronisation, famille, appareil', () => {
  let invite: string, grant: string, device: string, deviceId: string;
  const records = initialRecords();
  it('accepte les modèles réels et garde une révision par élément', async () => {
    await login(owner);
    for (const r of records) expect((await push(r)).status).toBe('ok');
    const rows = await db.query('select * from flow_records');
    expect(rows.rows).toHaveLength(records.length);
  });
  it('interdit les écritures directes et les lectures d’un autre compte', async () => {
    await login(mother);
    expect((await db.query('select * from flow_records')).rows).toHaveLength(0);
    await expect(
      db.query("insert into flow_records(owner_id,id,kind,data) values($1,'hack','habit','{}')", [owner]),
    ).rejects.toThrow();
    await expect(db.query('select * from family_grants')).rejects.toThrow();
  });
  it('refuse les payloads non valides et les données de santé', async () => {
    await login(owner);
    const r = records[0];
    await expect(call('sync_push', [crypto.randomUUID(), 'bad', 'habit', {}, false, 0])).rejects.toThrow();
    await expect(
      call('sync_push', [crypto.randomUUID(), 'bad', 'health', { date: '2026-11-06' }, false, 0]),
    ).rejects.toThrow();
    await expect(
      push({ ...r, id: 'bad-date', data: { ...r.data, created: '2026-02-30' } } as FlowRecord),
    ).rejects.toThrow();
  });
  it('valide tous les types synchronisables et les dates retournées par PostgreSQL', async () => {
    await login(owner);
    const rows: FlowRecord[] = [
      makeRecord('check', { habitId: 'starter-habit-0', date: '2026-11-06', done: true }, 'test-check'),
      makeRecord(
        'meal',
        { recipeId: 'recipe-wrap', title: 'Wrap', week: '2026-11-02', date: '', status: 'planned' },
        'test-meal',
      ),
      makeRecord(
        'shopping',
        {
          name: 'Riz',
          quantity: 80,
          unit: 'g',
          category: 'Épicerie',
          checked: false,
          boughtAt: '',
          sources: [],
          week: '',
        },
        'test-shopping',
      ),
      makeRecord(
        'inventory',
        { name: 'Fromage', quantity: 30, unit: 'g', category: 'Frais', expires: '2026-11-09' },
        'test-stock',
      ),
      makeRecord(
        'wellbeing',
        { date: '2026-11-06', mood: 2, activities: ['Basket'], win: 'Privé', note: 'Ne jamais partager' },
        'private-note',
      ),
    ];
    for (const r of rows) {
      const result = await push(r);
      expect(result.status).toBe('ok');
      expect(parseRemote(result.record).kind).toBe(r.kind);
    }
  });
  it('rejette un conflit et rejoue une écriture une seule fois', async () => {
    await login(owner);
    const r = records[0],
      op = crypto.randomUUID();
    const a = await push(r, 1, op),
      b = await push(r, 1, op);
    expect(a).toEqual(b);
    expect(a.record.revision).toBe(2);
    expect((await push(r, 1)).status).toBe('conflict');
  });
  it('crée une invitation à usage unique avec permissions explicites', async () => {
    await login(owner);
    const r = await call<{ token: string; id: string }>('issue_family_invite', [
      'Maman',
      ['messages', 'shopping', 'tasks'],
    ]);
    invite = r.token;
    grant = r.id;
    await login(mother);
    await call('accept_family_invite', [invite]);
    await expect(call('accept_family_invite', [invite])).rejects.toThrow();
    const grants = await call<Record<string, unknown>[]>('list_family_grants');
    expect(grants[0]).not.toHaveProperty('token_hash');
  });
  it('permet les propositions mais pas la modification des données personnelles', async () => {
    await login(mother);
    const id = await call<string>('add_family_item', [
      owner,
      'tasks',
      { title: 'Penser à la lessive', note: 'Quand tu as un moment.' },
    ]);
    expect((await db.query('select * from flow_records')).rows).toHaveLength(0);
    await expect(call('set_family_status', [id, 'accepted'])).rejects.toThrow();
    await expect(
      call('add_family_item', [owner, 'progress', { title: 'Bilan', note: 'tentative' }]),
    ).rejects.toThrow();
    await expect(
      call('add_family_item', [owner, 'health', { title: 'Traitement', note: '' }]),
    ).rejects.toThrow();
    await login(outsider);
    expect(await call('list_family_items')).toEqual([]);
    await expect(
      call('add_family_item', [owner, 'messages', { title: 'Intrusion', note: '' }]),
    ).rejects.toThrow();
    await login(owner);
    expect((await call<unknown[]>('list_family_items')).length).toBe(1);
    await call('set_family_status', [id, 'accepted']);
  });
  it('révoque immédiatement les lectures et les écritures familiales', async () => {
    await login(owner);
    await call('update_family_grant', [grant, [], true]);
    await login(mother);
    expect(await call('list_family_items')).toEqual([]);
    await expect(
      call('add_family_item', [owner, 'messages', { title: 'Encore', note: '' }]),
    ).rejects.toThrow();
  });
  it('rejette une proposition sans titre et une invitation expirée', async () => {
    await login(owner);
    await expect(call('add_family_item', [owner, 'messages', {}])).rejects.toThrow();
    const r = await call<{ token: string; id: string }>('issue_family_invite', ['Expirée', ['messages']]);
    await db.exec('reset role');
    await db.query("update family_grants set expires_at=now()-interval '1 day' where id=$1", [r.id]);
    await login(mother);
    await expect(call('accept_family_invite', [r.token])).rejects.toThrow();
  });
  it('limite le jeton appareil, cache la santé et refuse les appels directs', async () => {
    await login(owner);
    const previous = makeRecord(
      'task',
      {
        title: 'Déjà terminé',
        category: 'Studio',
        priority: 'Douce',
        due: '',
        repeat: 'none',
        reminder: '',
        created: '2020-01-01',
        doneDates: ['2020-01-02'],
        subtasks: [],
      },
      'device-history-one-off',
    );
    await push(previous);
    await push({ ...previous, id: 'device-history-recurring', data: { ...previous.data, repeat: 'daily' } });
    const r = await call<{ id: string; token: string }>('issue_device', ['Bureau']);
    device = r.token;
    deviceId = r.id;
    await expect(call('device_request', [device, 'dashboard', {}, null])).rejects.toThrow();
    await login('', 'service_role');
    const dashboard = await call<{ records: { id: string; kind: string; data: { doneDates?: string[] } }[] }>(
      'device_request',
      [device, 'dashboard', {}, null],
    );
    expect(dashboard.records.length).toBeGreaterThan(0);
    expect(dashboard.records.every((x) => !['wellbeing', 'health', 'recipe'].includes(x.kind))).toBe(true);
    expect(dashboard.records.find((x) => x.id === previous.id)?.data.doneDates).toEqual(['2020-01-02']);
    expect(dashboard.records.find((x) => x.id === 'device-history-recurring')?.data.doneDates).toEqual([]);
    await mkdir('firmware/tests/fixtures', { recursive: true });
    await writeFile('firmware/tests/fixtures/dashboard.json', JSON.stringify(dashboard));
    await expect(call('device_request', ['mf_wrong', 'dashboard', {}, null])).rejects.toThrow();
  });
  it('crée une tâche une seule fois lors des reconnexions', async () => {
    await login('', 'service_role');
    const op = crypto.randomUUID(),
      args = [device, 'task.create', { title: 'Ranger cinq minutes' }, op];
    expect(await call('device_request', args)).toEqual(await call('device_request', args));
    await login(owner);
    expect((await db.query('select * from flow_records where id=$1', ['device:' + op])).rows).toHaveLength(1);
  });
  it('refuse une validation de routine si la coche a changé sur un autre appareil', async () => {
    await login('', 'service_role');
    const dashboard = await call<{
      date: string;
      records: { id: string; revision: number; data: { checkRevision: number } }[];
    }>('device_request', [device, 'dashboard', {}, null]);
    const habit = dashboard.records.find((r) => r.id === 'starter-habit-0')!;
    const payload = {
      id: habit.id,
      revision: habit.revision,
      checkRevision: habit.data.checkRevision,
      date: dashboard.date,
      done: true,
    };
    expect(await call('device_request', [device, 'routine.set', payload, crypto.randomUUID()])).toMatchObject(
      { ok: true },
    );
    expect(
      await call('device_request', [device, 'routine.set', { ...payload, done: false }, crypto.randomUUID()]),
    ).toMatchObject({ conflict: true });
    await expect(
      call('device_request', [
        device,
        'routine.set',
        { ...payload, date: '2020-01-01' },
        crypto.randomUUID(),
      ]),
    ).rejects.toThrow();
  });
  it('applique une limite de fréquence par appareil', async () => {
    await db.exec('reset role');
    await db.query('update flow_devices set requests=60,window_start=now() where id=$1', [deviceId]);
    await login('', 'service_role');
    await expect(call('device_request', [device, 'dashboard', {}, null])).rejects.toMatchObject({
      code: 'P0429',
    });
    await db.exec('reset role');
    await db.query('update flow_devices set requests=0 where id=$1', [deviceId]);
  });
  it('rejette une opération appareil sur un objet privé et un jeton révoqué', async () => {
    await login('', 'service_role');
    await expect(
      call('device_request', [
        device,
        'task.complete',
        { id: 'wellbeing:2026-11-06', revision: 1 },
        crypto.randomUUID(),
      ]),
    ).rejects.toThrow();
    await login(owner);
    await call('revoke_device', [deviceId]);
    await login('', 'service_role');
    await expect(call('device_request', [device, 'dashboard', {}, null])).rejects.toThrow();
  });
  it('valide les recettes structurées et ne les donne qu’aux proches autorisés', async () => {
    const recipe = records.find((r) => r.kind === 'recipe')!;
    await login(owner);
    const invitation = await call<{ token: string }>('issue_family_invite', ['Cuisine', ['recipes']]);
    await login(mother);
    await call('accept_family_invite', [invitation.token]);
    const body = { title: recipe.data.title, note: '', recipe: recipe.data };
    await call('add_family_item', [owner, 'recipes', body]);
    expect(await call<unknown[]>('list_family_items')).toEqual([expect.objectContaining({ body })]);
    await expect(
      call('add_family_item', [owner, 'recipes', { ...body, recipe: { ...recipe.data, ingredients: [] } }]),
    ).rejects.toThrow();
    await expect(
      call('add_family_item', [owner, 'recipes', { ...body, title: 'Titre différent' }]),
    ).rejects.toThrow();
    await expect(call('add_family_item', [owner, 'messages', body])).rejects.toThrow();
    await login(outsider);
    expect(await call('list_family_items')).toEqual([]);
    await login(owner);
    expect(await call('list_family_items')).toEqual(
      expect.arrayContaining([expect.objectContaining({ body })]),
    );
  });
  it('synchronise les sous-tâches par date et rejette une date impossible', async () => {
    await login(owner);
    const task = makeRecord('task', {
      title: 'Étapes quotidiennes',
      category: 'Studio',
      priority: 'Douce',
      due: '',
      repeat: 'daily',
      reminder: '',
      created: '2026-11-07',
      doneDates: [],
      subtasks: [{ id: 'first', title: 'Un geste', done: false, doneDates: ['2026-11-07'] }],
    });
    expect((await push(task)).status).toBe('ok');
    await expect(
      call('sync_push', [
        crypto.randomUUID(),
        'bad-subtask-date',
        'task',
        { ...task.data, subtasks: [{ ...task.data.subtasks[0], doneDates: ['2026-02-30'] }] },
        false,
        0,
      ]),
    ).rejects.toThrow();
  });
});
