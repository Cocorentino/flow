-- Foundation for a fresh Flow project. Existing hosted projects may already contain this table.
create table if not exists public.flow_sync_events (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event_id uuid not null,
  device_id uuid not null,
  entity_type text not null check (char_length(entity_type) between 1 and 80),
  entity_id text not null check (char_length(entity_id) between 1 and 256),
  operation text not null check (operation in ('put', 'delete')),
  payload jsonb,
  logical_clock bigint not null check (logical_clock between 0 and 9007199254740991),
  received_at timestamptz not null default clock_timestamp(),
  primary key(user_id, event_id),
  check ((operation = 'put' and payload is not null) or (operation = 'delete' and payload is null))
);

create index if not exists flow_sync_events_user_order_idx
  on public.flow_sync_events(user_id, received_at, event_id);
create index if not exists flow_sync_events_entity_idx
  on public.flow_sync_events(user_id, entity_type, entity_id, logical_clock);

alter table public.flow_sync_events enable row level security;
create policy flow_read_own_events on public.flow_sync_events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy flow_insert_own_events on public.flow_sync_events
  for insert to authenticated with check ((select auth.uid()) = user_id);
