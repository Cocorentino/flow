-- Flow 2.0: append-only, offline-first synchronization through flow_sync_events.
-- Browser clients may only append and read their own events. Updates and deletes stay revoked.
grant select, insert on table public.flow_sync_events to authenticated;
revoke update, delete, truncate on table public.flow_sync_events from anon, authenticated;

alter table public.flow_sync_events
  add constraint flow_sync_events_entity_id_format
  check (entity_id ~ '^[a-zA-Z0-9:_-]{1,160}$') not valid;
alter table public.flow_sync_events validate constraint flow_sync_events_entity_id_format;

alter table public.flow_sync_events
  add constraint flow_sync_events_entity_type_known
  check (entity_type in ('habit','check','task','recipe','meal','shopping','inventory','wellbeing')) not valid;
alter table public.flow_sync_events validate constraint flow_sync_events_entity_type_known;

alter table public.flow_records add column source_event_id uuid;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.flow_validate_sync_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and auth.uid() <> new.user_id then
    raise exception 'Événement interdit' using errcode = '42501';
  end if;
  if new.operation = 'put' then
    perform public.validate_record(new.entity_type, new.payload);
  end if;
  return new;
end
$$;

create function private.flow_materialize_sync_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.operation = 'put' then
    insert into public.flow_records(owner_id, id, kind, data, revision, deleted, updated_at, source_event_id)
    values (new.user_id, new.entity_id, new.entity_type, new.payload, new.logical_clock, false, new.received_at, new.event_id)
    on conflict(owner_id, id) do update
      set kind = excluded.kind,
          data = excluded.data,
          revision = excluded.revision,
          deleted = false,
          updated_at = excluded.updated_at,
          source_event_id = excluded.source_event_id
      where (excluded.revision, excluded.source_event_id::text) >
            (flow_records.revision, coalesce(flow_records.source_event_id::text, ''));
  else
    update public.flow_records
       set revision = new.logical_clock,
           deleted = true,
           updated_at = new.received_at,
           source_event_id = new.event_id
     where owner_id = new.user_id
       and id = new.entity_id
       and (new.logical_clock, new.event_id::text) >
           (revision, coalesce(source_event_id::text, ''));
  end if;
  return new;
end
$$;

create function private.flow_emit_server_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Writes materialized from an incoming event must not emit a second event.
  if pg_trigger_depth() > 1 then return new; end if;
  insert into public.flow_sync_events(
    user_id, event_id, device_id, entity_type, entity_id, operation, payload, logical_clock
  ) values (
    new.owner_id,
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000000'::uuid,
    new.kind,
    new.id,
    case when new.deleted then 'delete' else 'put' end,
    case when new.deleted then null else new.data end,
    new.revision
  );
  return new;
end
$$;

revoke all on function private.flow_validate_sync_event() from public, anon, authenticated;
revoke all on function private.flow_materialize_sync_event() from public, anon, authenticated;
revoke all on function private.flow_emit_server_event() from public, anon, authenticated;

create trigger flow_sync_events_validate
before insert on public.flow_sync_events
for each row execute function private.flow_validate_sync_event();

create trigger flow_sync_events_materialize
after insert on public.flow_sync_events
for each row execute function private.flow_materialize_sync_event();

create trigger flow_records_emit_event
after insert or update on public.flow_records
for each row execute function private.flow_emit_server_event();

comment on table public.flow_sync_events is
  'Append-only per-user event log used by Flow offline-first synchronization.';
