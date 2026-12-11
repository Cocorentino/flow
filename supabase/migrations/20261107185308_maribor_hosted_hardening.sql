-- Hosted deployment review: fix the helper search path and cover foreign-key lookups.
alter function public.allowed_permissions(text[]) set search_path = '';
create index family_author_idx on public.family_items(author_id, created_at);
create index device_owner_idx on public.flow_devices(owner_id);
