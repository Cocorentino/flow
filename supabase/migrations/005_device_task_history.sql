-- Preserve completion of a one-off task from an earlier day in the device view.
create or replace function public.device_request(p_token text,p_action text,p_payload jsonb default '{}',p_op uuid default null) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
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
    when 'task' then jsonb_build_object('title',rr.data->'title','due',rr.data->'due','repeat',rr.data->'repeat','doneDates',case when rr.data->>'repeat'='none' and jsonb_array_length(rr.data->'doneDates')>0 then jsonb_build_array(rr.data->'doneDates'->0) else coalesce((select jsonb_agg(v) from jsonb_array_elements_text(rr.data->'doneDates') v where v=day),'[]') end,'created',rr.data->'created')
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
