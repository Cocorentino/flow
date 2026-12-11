-- Run via the authenticated management connection on the dedicated Maribor project.
-- All fixture rows and mutations are rolled back. This does not test Auth login or email.
begin;
select set_config('flow.test_owner', gen_random_uuid()::text, true),
       set_config('flow.test_member', gen_random_uuid()::text, true);
insert into auth.users(id) values (current_setting('flow.test_owner')::uuid), (current_setting('flow.test_member')::uuid);
select set_config('request.jwt.claim.sub', current_setting('flow.test_owner'), true);
set local role authenticated;
do $$
declare result jsonb; replay jsonb; invitation jsonb; device jsonb; op uuid:=gen_random_uuid();
        task jsonb:='{"title":"Fixture de vérification","category":"Studio","priority":"Douce","due":"","repeat":"none","reminder":"","doneDates":[],"subtasks":[],"created":"2026-11-07"}';
begin
  result:=public.sync_push(op,'hosted-smoke-task','task',task,false,0);
  if result->>'status'<>'ok' or (result->'record'->>'revision')::int<>1 then raise exception 'Initial write failed'; end if;
  replay:=public.sync_push(op,'hosted-smoke-task','task',task,false,0);
  if replay<>result then raise exception 'Idempotency failed'; end if;
  result:=public.sync_push(gen_random_uuid(),'hosted-smoke-task','task',task,false,0);
  if result->>'status'<>'conflict' then raise exception 'Revision conflict failed'; end if;
  if (select count(*) from public.flow_records)<>1 then raise exception 'Owner read failed'; end if;
  begin
    perform public.sync_push(gen_random_uuid(),'hosted-smoke-health','health','{}',false,0);
    raise exception 'Health data was accepted';
  exception when sqlstate '22023' then null; end;
  begin
    insert into public.flow_records(owner_id,id,kind,data) values(auth.uid(),'direct-write','task',task);
    raise exception 'Direct write was accepted';
  exception when insufficient_privilege then null; end;
  invitation:=public.issue_family_invite('Fixture de vérification',array['recipes']);
  perform set_config('flow.test_invite',invitation->>'token',true);
  perform set_config('flow.test_grant',invitation->>'id',true);
  device:=public.issue_device('Fixture de vérification');
  perform set_config('flow.test_device',device->>'token',true);
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('flow.test_member'),true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.flow_records)<>0 then raise exception 'Cross-account read allowed'; end if;
  perform public.accept_family_invite(current_setting('flow.test_invite'));
  if jsonb_array_length(public.list_family_grants())<>1 then raise exception 'Invitation acceptance failed'; end if;
  perform public.add_family_item(current_setting('flow.test_owner')::uuid,'recipes','{"title":"Recette de vérification","note":"Fictive"}');
  begin
    perform public.add_family_item(current_setting('flow.test_owner')::uuid,'tasks','{"title":"Interdit","note":""}');
    raise exception 'Unshared category accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.device_request(current_setting('flow.test_device'),'dashboard');
    raise exception 'Device RPC accessible to browser role';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('flow.test_owner'),true);
set local role authenticated;
do $$
begin
  if jsonb_array_length(public.list_family_items())<>1 then raise exception 'Owner cannot read suggestion'; end if;
  perform public.update_family_grant(current_setting('flow.test_grant')::uuid,array['recipes'],true);
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('flow.test_member'),true);
set local role authenticated;
do $$ begin
  if jsonb_array_length(public.list_family_items())<>0 then raise exception 'Revocation did not hide suggestions'; end if;
end $$;
reset role;
set local role service_role;
do $$
declare result jsonb;
begin
  result:=public.device_request(current_setting('flow.test_device'),'dashboard');
  if jsonb_array_length(result->'records')<>1 then raise exception 'Device dashboard failed'; end if;
  if result->'records'->0->>'kind'<>'task' then raise exception 'Unexpected device record'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform public.list_family_items();
    raise exception 'Anonymous RPC allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.flow_records;
    raise exception 'Anonymous read allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'passed' as hosted_sql_checks, 'sync, replay, conflict, owner isolation, private health, family permissions, revocation, device scopes' as verified;
rollback;
