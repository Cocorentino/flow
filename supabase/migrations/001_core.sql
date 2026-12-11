-- Maribor Flow. Execute as postgres through the Supabase SQL editor / migrations.
-- No private data can be read by family members or a device via flow_records.
create table public.flow_records (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id text not null check(id ~ '^[a-zA-Z0-9:_-]{1,160}$'),
 kind text not null check(kind in ('habit','check','task','recipe','meal','shopping','inventory','wellbeing')),
 data jsonb not null, revision bigint not null default 1, deleted boolean not null default false,
 updated_at timestamptz not null default now(), primary key(owner_id,id)
);
create table public.flow_receipts(owner_id uuid not null,op_id uuid not null,result jsonb not null,created_at timestamptz not null default now(),primary key(owner_id,op_id));
create table public.family_grants(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 member_id uuid references auth.users(id) on delete cascade,label text not null,
 permissions text[] not null,token_hash text unique not null,expires_at timestamptz not null default now()+interval '7 days',revoked boolean not null default false,
 check(member_id is null or member_id<>owner_id)
);
create unique index one_active_family_member on public.family_grants(owner_id,member_id) where not revoked and member_id is not null;
create table public.family_items(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,permission text not null,body jsonb not null,
 status text not null default 'pending' check(status in ('pending','read','accepted','rejected')),created_at timestamptz not null default now()
);
create table public.flow_devices(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null,token_hash text unique not null,revoked boolean not null default false,
 expires_at timestamptz not null default now()+interval '90 days',last_seen timestamptz,
 window_start timestamptz not null default now(),requests integer not null default 0
);
create table public.device_receipts(device_id uuid not null references public.flow_devices(id) on delete cascade,op_id uuid not null,result jsonb not null,created_at timestamptz not null default now(),primary key(device_id,op_id));
create index family_owner_idx on public.family_items(owner_id,created_at);
create index family_member_idx on public.family_grants(member_id) where not revoked;
alter table public.flow_records enable row level security;
alter table public.flow_receipts enable row level security;
alter table public.family_grants enable row level security;
alter table public.family_items enable row level security;
alter table public.flow_devices enable row level security;
alter table public.device_receipts enable row level security;
create policy owner_read on public.flow_records for select to authenticated using(owner_id=(select auth.uid()));
revoke all on public.flow_records,public.flow_receipts,public.family_grants,public.family_items,public.flow_devices,public.device_receipts from anon,authenticated;
grant select on public.flow_records to authenticated;

-- A deliberately small, recursive validator for the generated JSON Schema subset.
-- Schema files are produced from the same Zod domain definitions as the application.
create table public.payload_schemas(kind text primary key,schema jsonb not null);
alter table public.payload_schemas enable row level security;
revoke all on public.payload_schemas from anon,authenticated;
create function public.schema_valid(s jsonb,v jsonb) returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
declare typ text; k text; item jsonb; branch jsonb; n numeric; raw text;
begin
 if s ? 'anyOf' then
  for branch in select value from jsonb_array_elements(s->'anyOf') loop
   if public.schema_valid(branch,v) then return true; end if;
  end loop; return false;
 end if;
 if s ? 'const' and v is distinct from s->'const' then return false; end if;
 if s ? 'enum' and not (s->'enum' @> jsonb_build_array(v)) then return false; end if;
 typ:=s->>'type';
 if v is null then return false; end if;
 if typ='object' then
  if jsonb_typeof(v)<>'object' then return false; end if;
  for k in select jsonb_array_elements_text(coalesce(s->'required','[]')) loop if not v?k then return false; end if; end loop;
  for k,item in select * from jsonb_each(v) loop
   if not (s->'properties'?k) then if s->>'additionalProperties'='false' then return false; end if;
   elsif not public.schema_valid(s->'properties'->k,item) then return false; end if;
  end loop;
 elsif typ='array' then
  if jsonb_typeof(v)<>'array' then return false; end if;
  if jsonb_array_length(v)<coalesce((s->>'minItems')::int,0) or jsonb_array_length(v)>coalesce((s->>'maxItems')::int,10000) then return false; end if;
  for item in select jsonb_array_elements(v) loop if not public.schema_valid(s->'items',item) then return false; end if; end loop;
 elsif typ='string' then
  if jsonb_typeof(v)<>'string' then return false; end if; raw:=v#>>'{}';
  if length(raw)<coalesce((s->>'minLength')::int,0) or length(raw)>coalesce((s->>'maxLength')::int,10000) then return false; end if;
  if s?'pattern' and raw !~ (s->>'pattern') then return false; end if;
  if s->>'format'='date' then if to_char(raw::date,'YYYY-MM-DD')<>raw then return false; end if; end if;
 elsif typ='number' or typ='integer' then
  if jsonb_typeof(v)<>'number' then return false; end if;n:=(v#>>'{}')::numeric;
  if typ='integer' and n<>trunc(n) then return false; end if;
  if s?'minimum' and n<(s->>'minimum')::numeric or s?'maximum' and n>(s->>'maximum')::numeric then return false; end if;
  if s?'exclusiveMinimum' and n<=(s->>'exclusiveMinimum')::numeric then return false; end if;
 elsif typ='boolean' then if jsonb_typeof(v)<>'boolean' then return false; end if;
 else return false;
 end if; return true;
exception when others then return false;
end $$;
create function public.require_user() returns uuid language plpgsql stable security definer set search_path=public,pg_temp as $$
begin if auth.uid() is null then raise exception 'Connexion requise' using errcode='42501';end if; return auth.uid();end $$;
create function public.validate_record(p_kind text,p_data jsonb) returns void language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s jsonb;
begin
 select schema into s from public.payload_schemas where kind=p_kind;
 if s is null or p_kind='health' or octet_length(p_data::text)>40000 or not public.schema_valid(s,p_data) then raise exception 'Données invalides' using errcode='22023';end if;
end $$;
create function public.sync_push(p_op uuid,p_id text,p_kind text,p_data jsonb,p_deleted boolean,p_base bigint) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=public.require_user();r public.flow_records;receipt jsonb;result jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select x.result into receipt from public.flow_receipts x where owner_id=u and op_id=p_op;
 if found then return receipt;end if;
 if p_id is null or p_id !~ '^[a-zA-Z0-9:_-]{1,160}$' or (p_kind<>'check' and length(p_id)>100) or p_base is null or p_base<0 or p_deleted is null then raise exception 'Opération invalide';end if;
 perform public.validate_record(p_kind,p_data);
 select * into r from public.flow_records where owner_id=u and id=p_id for update;
 if (not found and p_base<>0) or (found and (r.revision<>p_base or r.kind<>p_kind)) then
  result:=jsonb_build_object('status','conflict','record',case when r.id is null then null else to_jsonb(r) end);
 else
  if r.id is null and (select count(*) from public.flow_records where owner_id=u)>=20000 then raise exception 'Limite de 20000 éléments atteinte';end if;
  insert into public.flow_records(owner_id,id,kind,data,revision,deleted) values(u,p_id,p_kind,p_data,p_base+1,p_deleted)
   on conflict(owner_id,id) do update set data=excluded.data,revision=excluded.revision,deleted=excluded.deleted,updated_at=now() returning * into r;
  result:=jsonb_build_object('status','ok','record',to_jsonb(r));
 end if;
 insert into public.flow_receipts(owner_id,op_id,result) values(u,p_op,result);return result;
end $$;

create function public.allowed_permissions(p text[]) returns boolean language sql immutable as $$ select p is not null and cardinality(p)>0 and cardinality(p)<=6 and p<@array['recipes','meals','shopping','tasks','messages','progress']::text[] and array_position(p,null) is null $$;
create function public.family_allowed(p_owner uuid,p_permission text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$ select auth.uid() is not null and (p_owner=auth.uid() or exists(select 1 from public.family_grants where owner_id=p_owner and member_id=auth.uid() and not revoked and p_permission=any(permissions))) $$;
create function public.issue_family_invite(p_label text,p_permissions text[]) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=public.require_user();token text:=gen_random_uuid()::text||gen_random_uuid()::text;new_id uuid;
begin
 if length(trim(p_label)) not between 1 and 80 or not public.allowed_permissions(p_permissions) then raise exception 'Invitation invalide';end if;
 if (select count(*) from public.family_grants where owner_id=u and not revoked)>20 then raise exception 'Trop d’invitations actives';end if;
 insert into public.family_grants(owner_id,label,permissions,token_hash) values(u,trim(p_label),p_permissions,encode(sha256(convert_to(token,'UTF8')),'hex')) returning id into new_id;
 return jsonb_build_object('id',new_id,'token',token);
end $$;
create function public.accept_family_invite(p_token text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=public.require_user();g public.family_grants;
begin
 select * into g from public.family_grants where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
 if not found or g.revoked or g.member_id is not null or g.expires_at<now() or g.owner_id=u then raise exception 'Invitation invalide ou expirée';end if;
 update public.family_grants set member_id=u where id=g.id;
end $$;
create function public.list_family_grants() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$ select coalesce(jsonb_agg(to_jsonb(g)-'token_hash'),'[]') from public.family_grants g where owner_id=public.require_user() or (member_id=auth.uid() and not revoked) $$;
create function public.update_family_grant(p_id uuid,p_permissions text[],p_revoked boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_revoked is null or (not p_revoked and not public.allowed_permissions(p_permissions)) then raise exception 'Permissions invalides';end if;
 update public.family_grants set permissions=p_permissions,revoked=p_revoked where id=p_id and owner_id=public.require_user();
 if not found then raise exception 'Accès interdit' using errcode='42501';end if;
end $$;
create function public.add_family_item(p_owner uuid,p_permission text,p_body jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=public.require_user();new_id uuid;
begin
 if p_permission not in ('recipes','meals','shopping','tasks','messages','progress') or not public.family_allowed(p_owner,p_permission) or (p_permission='progress' and p_owner<>u) then raise exception 'Permission refusée' using errcode='42501';end if;
 if jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>6000 or jsonb_typeof(p_body->'title') is distinct from 'string' or length(trim(p_body->>'title')) not between 1 and 160 or jsonb_typeof(p_body->'note') is distinct from 'string' or length(p_body->>'note')>4000 then raise exception 'Suggestion invalide';end if;
 if p_permission='shopping' then
  if not(p_body ?& array['quantity','unit','checked']) or jsonb_typeof(p_body->'quantity')<>'number' or (p_body->>'quantity')::numeric<=0 or (p_body->>'quantity')::numeric>100000 or p_body->>'unit' not in ('g','ml','pièce') or p_body->'checked'<>'false'::jsonb then raise exception 'Produit invalide';end if;
  p_body:=jsonb_build_object('title',p_body->>'title','note',p_body->>'note','quantity',p_body->'quantity','unit',p_body->>'unit','checked',false);
 else p_body:=jsonb_build_object('title',p_body->>'title','note',p_body->>'note');end if;
 if (select count(*) from public.family_items where author_id=u and created_at>now()-interval '1 hour')>=100 then raise exception 'Trop de suggestions, réessayez plus tard';end if;
 insert into public.family_items(owner_id,author_id,permission,body) values(p_owner,u,p_permission,p_body) returning id into new_id;return new_id;
end $$;
create function public.list_family_items() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$ select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at desc),'[]') from (select * from public.family_items where public.family_allowed(owner_id,permission) order by created_at desc limit 500) i $$;
create function public.set_family_status(p_id uuid,p_status text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_status not in ('read','accepted','rejected') then raise exception 'Statut invalide';end if;
 update public.family_items set status=p_status where id=p_id and owner_id=public.require_user();
 if not found then raise exception 'Permission refusée' using errcode='42501';end if;
end $$;
create function public.toggle_family_shopping(p_id uuid,p_checked boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.require_user();
 if p_checked is null then raise exception 'Valeur invalide';end if;
 update public.family_items set body=jsonb_set(body,'{checked}',to_jsonb(p_checked)) where id=p_id and permission='shopping' and public.family_allowed(owner_id,'shopping');
 if not found then raise exception 'Permission refusée' using errcode='42501';end if;
end $$;

create function public.issue_device(p_name text) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=public.require_user();token text:='mf_'||gen_random_uuid()::text||gen_random_uuid()::text;new_id uuid;
begin
 if length(trim(p_name)) not between 1 and 80 then raise exception 'Nom invalide';end if;
 if (select count(*) from public.flow_devices where owner_id=u and not revoked and expires_at>now())>=5 then raise exception 'Maximum de cinq écrans actifs';end if;
 insert into public.flow_devices(owner_id,name,token_hash) values(u,p_name,encode(sha256(convert_to(token,'UTF8')),'hex')) returning id into new_id;
 return jsonb_build_object('id',new_id,'token',token);
end $$;
create function public.list_devices() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$ select coalesce(jsonb_agg(to_jsonb(d)-'token_hash'),'[]') from public.flow_devices d where owner_id=public.require_user() $$;
create function public.revoke_device(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin update public.flow_devices set revoked=true where id=p_id and owner_id=public.require_user();if not found then raise exception 'Accès interdit';end if;end $$;

-- Device operations run through an Edge Function. This RPC is never callable by browsers.
create function public.device_request(p_token text,p_action text,p_payload jsonb default '{}',p_op uuid default null) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.flow_devices;r public.flow_records;result jsonb;day text:=to_char(now() at time zone 'Europe/Ljubljana','YYYY-MM-DD');rid text;body jsonb;family public.family_items;check_rev bigint;
begin
 select * into d from public.flow_devices where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
 if not found or d.revoked or d.expires_at<now() then raise exception 'Appareil non autorisé' using errcode='42501';end if;
 if d.window_start<now()-interval '1 minute' then d.window_start:=now();d.requests:=0;end if;
 if d.requests>=60 then raise exception 'Limite de requêtes' using errcode='P0429';end if;
 update public.flow_devices set requests=d.requests+1,window_start=d.window_start,last_seen=now() where id=d.id;
 if p_action='dashboard' then
  select jsonb_build_object('date',day,'serverTime',now(),'limit',80,'records',coalesce(jsonb_agg(jsonb_build_object('id',rr.id,'kind',rr.kind,'data',
   case rr.kind when 'habit' then jsonb_build_object('title',rr.data->'title','days',rr.data->'days','created',rr.data->'created','checkRevision',coalesce((select revision from public.flow_records where owner_id=d.owner_id and id='check:'||rr.id||':'||day),0))
    when 'task' then jsonb_build_object('title',rr.data->'title','due',rr.data->'due','repeat',rr.data->'repeat','doneDates',coalesce((select jsonb_agg(v) from jsonb_array_elements_text(rr.data->'doneDates') v where v=day),'[]'),'created',rr.data->'created')
    when 'shopping' then jsonb_build_object('name',rr.data->'name','quantity',rr.data->'quantity','unit',rr.data->'unit','checked',rr.data->'checked')
    when 'meal' then jsonb_build_object('title',rr.data->'title','status',rr.data->'status','week',rr.data->'week') else rr.data end,'revision',rr.revision) order by rr.kind,rr.id),'[]')) into result
   from (select * from public.flow_records where owner_id=d.owner_id and not deleted and kind in ('habit','check','task','meal','shopping') and (kind<>'check' or data->>'date'=day) and (kind<>'meal' or data->>'week'=to_char(date_trunc('week',now() at time zone 'Europe/Ljubljana'),'YYYY-MM-DD')) order by kind,id limit 80) rr;
  select result||jsonb_build_object('suggestions',coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',left(x.body->>'title',80),'status',x.status)),'[]')) into result from (select * from public.family_items where owner_id=d.owner_id order by created_at desc limit 5) x;
  if octet_length(result::text)>24576 then raise exception 'Tableau de bord trop volumineux';end if;
  return result;
 end if;
 if p_op is null then raise exception 'Identifiant d’opération requis';end if;
 select x.result into result from public.device_receipts x where device_id=d.id and op_id=p_op;
 if found then return result;end if;
 if p_action not in ('routine.set','meal.select','shopping.set','task.create','task.complete','suggestion.read') then raise exception 'Action interdite' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(d.owner_id::text,0));
 if p_action='suggestion.read' then
  update public.family_items set status=case when status='pending' then 'read' else status end where owner_id=d.owner_id and id=(p_payload->>'id')::uuid returning * into family;
  if not found then raise exception 'Suggestion inconnue';end if;
  result:=jsonb_build_object('ok',true);
 else
  rid:=p_payload->>'id';
  if p_action='task.create' then
   rid:='device:'||p_op::text;body:=jsonb_build_object('title',p_payload->>'title','category','Studio','priority','Douce','due',day,'repeat','none','reminder','','doneDates','[]'::jsonb,'subtasks','[]'::jsonb,'created',day);
   perform public.validate_record('task',body);
   if (select count(*) from public.flow_records where owner_id=d.owner_id)>=20000 then raise exception 'Limite atteinte';end if;
   insert into public.flow_records(owner_id,id,kind,data) values(d.owner_id,rid,'task',body) returning * into r;
  else
   select * into r from public.flow_records where owner_id=d.owner_id and id=rid and not deleted for update;
   if not found then raise exception 'Élément inconnu';end if;
   if (p_payload->>'revision') is null or (p_payload->>'revision')::bigint<>r.revision then
    result:=jsonb_build_object('ok',false,'conflict',true);
   elsif p_action='routine.set' and r.kind='habit' then
    if jsonb_typeof(p_payload->'done') is distinct from 'boolean' then raise exception 'Valeur invalide';end if;
    if p_payload->>'date' is distinct from day then raise exception 'Date périmée, actualisez l’écran';end if;
    rid:='check:'||r.id||':'||day;body:=jsonb_build_object('habitId',r.id,'date',day,'done',p_payload->'done');
    select revision into check_rev from public.flow_records where owner_id=d.owner_id and id=rid;
    if (p_payload->>'checkRevision')::bigint is distinct from coalesce(check_rev,0) then result:=jsonb_build_object('ok',false,'conflict',true);
    else insert into public.flow_records(owner_id,id,kind,data) values(d.owner_id,rid,'check',body) on conflict(owner_id,id) do update set data=excluded.data,deleted=false,revision=flow_records.revision+1,updated_at=now() returning * into r;end if;
   elsif p_action='shopping.set' and r.kind='shopping' then
    if jsonb_typeof(p_payload->'done') is distinct from 'boolean' then raise exception 'Valeur invalide';end if;
    update public.flow_records set data=data||jsonb_build_object('checked',p_payload->'done','boughtAt',case when (p_payload->>'done')::boolean then day else '' end),revision=revision+1,updated_at=now() where owner_id=d.owner_id and id=rid returning * into r;
   elsif p_action='meal.select' and r.kind='meal' then
    update public.flow_records set data=data||jsonb_build_object('status','eaten','date',day),revision=revision+1,updated_at=now() where owner_id=d.owner_id and id=rid returning * into r;
   elsif p_action='task.complete' and r.kind='task' then
    update public.flow_records set data=jsonb_set(data,'{doneDates}',case when data->'doneDates' @> jsonb_build_array(day) then data->'doneDates' else data->'doneDates'||jsonb_build_array(day) end),revision=revision+1,updated_at=now() where owner_id=d.owner_id and id=rid returning * into r;
   else raise exception 'Action non autorisée sur cet élément' using errcode='42501';end if;
  end if;
  if result is null then result:=jsonb_build_object('ok',true,'id',r.id,'revision',r.revision);end if;
 end if;
 insert into public.device_receipts(device_id,op_id,result) values(d.id,p_op,result);return result;
end $$;

-- Default EXECUTE PUBLIC must be revoked on every helper and security-definer function.
do $$ declare f record;begin
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and proname=any(array['schema_valid','require_user','validate_record','sync_push','allowed_permissions','family_allowed','issue_family_invite','accept_family_invite','list_family_grants','update_family_grant','add_family_item','list_family_items','set_family_status','toggle_family_shopping','issue_device','list_devices','revoke_device','device_request']) loop
  execute format('revoke execute on function %s from public,anon,authenticated',f.signature);
 end loop;
end $$;
grant execute on function public.sync_push(uuid,text,text,jsonb,boolean,bigint),public.issue_family_invite(text,text[]),public.accept_family_invite(text),public.list_family_grants(),public.update_family_grant(uuid,text[],boolean),public.add_family_item(uuid,text,jsonb),public.list_family_items(),public.set_family_status(uuid,text),public.toggle_family_shopping(uuid,boolean),public.issue_device(text),public.list_devices(),public.revoke_device(uuid) to authenticated;
grant execute on function public.device_request(text,text,jsonb,uuid) to service_role;
