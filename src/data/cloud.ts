import { createClient } from '@supabase/supabase-js';
import { recordSchema, type FlowRecord } from '../domain/model';
import type { SyncTransport } from './sync';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const cloud = url && key ? createClient(url, key) : null;

let memoryDeviceId = crypto.randomUUID();
function deviceId() {
  try {
    const saved = localStorage.getItem('flow-device-id');
    if (saved && /^[0-9a-f-]{36}$/i.test(saved)) return saved;
    const created = crypto.randomUUID();
    localStorage.setItem('flow-device-id', created);
    return created;
  } catch {
    return memoryDeviceId;
  }
}

interface SyncEvent {
  event_id: string;
  entity_type: FlowRecord['kind'];
  entity_id: string;
  operation: 'put' | 'delete';
  payload: unknown | null;
  logical_clock: number;
  received_at: string;
}

let legacyCloud = false;
function missingEventLog(error: { code?: string; message?: string }) {
  return (
    ['PGRST205', '42P01'].includes(error.code ?? '') || /not found|does not exist/i.test(error.message ?? '')
  );
}
async function legacyPush(op: Parameters<SyncTransport['push']>[0]) {
  const { data, error } = await cloud!.rpc('sync_push', {
    p_op: op.opId,
    p_id: op.id,
    p_kind: op.record.kind,
    p_data: op.record.data,
    p_deleted: op.record.deleted,
    p_base: op.baseRevision,
  });
  if (error) throw error;
  return { status: data.status, record: data.record ? parseRemote(data.record) : null };
}
async function legacyPull() {
  const records: FlowRecord[] = [];
  let after = '';
  for (;;) {
    const { data, error } = await cloud!
      .from('flow_records')
      .select('*')
      .gt('id', after)
      .order('id')
      .limit(500);
    if (error) throw error;
    for (const item of data) records.push(parseRemote(item));
    if (data.length < 500) break;
    after = data[data.length - 1].id;
  }
  return records;
}

export function cloudTransport(): SyncTransport {
  if (!cloud) throw new Error('Le cloud n’est pas configuré.');
  return {
    async push(op) {
      if (legacyCloud) return legacyPush(op);
      const logicalClock = Math.max(op.baseRevision + 1, 1);
      const event = {
        event_id: op.opId,
        device_id: deviceId(),
        entity_type: op.record.kind,
        entity_id: op.id,
        operation: op.record.deleted ? ('delete' as const) : ('put' as const),
        payload: op.record.deleted ? null : op.record.data,
        logical_clock: logicalClock,
      };
      const { error } = await cloud!.from('flow_sync_events').insert(event);
      if (error && missingEventLog(error)) {
        legacyCloud = true;
        return legacyPush(op);
      }
      if (error && error.code !== '23505') throw error;
      if (error?.code === '23505') {
        const replay = await cloud!
          .from('flow_sync_events')
          .select('entity_type,entity_id,operation,logical_clock')
          .eq('event_id', op.opId)
          .maybeSingle();
        if (
          replay.error ||
          !replay.data ||
          replay.data.entity_type !== event.entity_type ||
          replay.data.entity_id !== event.entity_id ||
          replay.data.operation !== event.operation ||
          Number(replay.data.logical_clock) !== logicalClock
        )
          throw replay.error ?? new Error('La confirmation de synchronisation est incohérente.');
      }
      return { status: 'ok', record: { ...op.record, revision: logicalClock } };
    },
    async pull() {
      if (legacyCloud) return legacyPull();
      // The event log is append-only. Stable ordered pagination cannot skip events added during a pull.
      const events: SyncEvent[] = [];
      let offset = 0;
      for (;;) {
        const { data, error } = await cloud!
          .from('flow_sync_events')
          .select('event_id,entity_type,entity_id,operation,payload,logical_clock,received_at')
          .order('received_at', { ascending: true })
          .order('event_id', { ascending: true })
          .range(offset, offset + 499);
        if (error && missingEventLog(error)) {
          legacyCloud = true;
          return legacyPull();
        }
        if (error) throw error;
        events.push(...(data as SyncEvent[]));
        if (data.length < 500) break;
        offset += data.length;
      }

      const winners = new Map<string, { event: SyncEvent; record: FlowRecord | null }>();
      for (const event of events) {
        const previous = winners.get(event.entity_id);
        if (
          previous &&
          (previous.event.logical_clock > event.logical_clock ||
            (previous.event.logical_clock === event.logical_clock &&
              previous.event.event_id.localeCompare(event.event_id) >= 0))
        )
          continue;
        if (event.operation === 'delete') {
          winners.set(event.entity_id, {
            event,
            record: previous?.record
              ? {
                  ...previous.record,
                  revision: Number(event.logical_clock),
                  updatedAt: event.received_at,
                  deleted: true,
                }
              : null,
          });
          continue;
        }
        winners.set(event.entity_id, {
          event,
          record: recordSchema.parse({
            id: event.entity_id,
            kind: event.entity_type,
            data: event.payload,
            deleted: false,
            revision: Number(event.logical_clock),
            updatedAt: event.received_at,
          }) as FlowRecord,
        });
      }
      return [...winners.values()].flatMap(({ record }) => (record ? [record] : []));
    },
  };
}
// Compatibility parser used by the family/device PostgreSQL integration tests.
export function parseRemote(r: Record<string, unknown>) {
  return recordSchema.parse({
    id: r.id,
    kind: r.kind,
    data: r.data,
    deleted: r.deleted,
    revision: Number(r.revision),
    updatedAt: r.updated_at,
  }) as FlowRecord;
}
export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!cloud) throw new Error('Connectez d’abord le projet Supabase.');
  const { data, error } = await cloud.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
