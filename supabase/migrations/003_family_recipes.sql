-- Additive upgrade: existing text suggestions remain readable and editable.
create or replace function public.add_family_item(p_owner uuid,p_permission text,p_body jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=public.require_user();new_id uuid;
begin
 if p_permission is null or p_permission not in ('recipes','meals','shopping','tasks','messages','progress') or not public.family_allowed(p_owner,p_permission) or (p_permission='progress' and p_owner<>u) then
  raise exception 'Permission refusée' using errcode='42501';
 end if;
 if jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>40000 or jsonb_typeof(p_body->'title') is distinct from 'string' or length(trim(p_body->>'title')) not between 1 and 160 or jsonb_typeof(p_body->'note') is distinct from 'string' or length(p_body->>'note')>4000 then raise exception 'Suggestion invalide';end if;
 if p_body ? 'recipe' then
  if p_permission<>'recipes' then raise exception 'Recette non autorisée';end if;
  perform public.validate_record('recipe',p_body->'recipe');
  if p_body->>'title' is distinct from p_body->'recipe'->>'title' then raise exception 'Titre incohérent';end if;
  p_body:=jsonb_build_object('title',p_body->>'title','note',p_body->>'note','recipe',p_body->'recipe');
 else
  if octet_length(p_body::text)>6000 then raise exception 'Suggestion trop longue';end if;
  if p_permission='shopping' then
   if not(p_body ?& array['quantity','unit','checked']) or jsonb_typeof(p_body->'quantity')<>'number' or (p_body->>'quantity')::numeric<=0 or (p_body->>'quantity')::numeric>100000 or p_body->>'unit' not in ('g','ml','pièce') or p_body->'checked'<>'false'::jsonb then raise exception 'Produit invalide';end if;
   p_body:=jsonb_build_object('title',p_body->>'title','note',p_body->>'note','quantity',p_body->'quantity','unit',p_body->>'unit','checked',false);
  else p_body:=jsonb_build_object('title',p_body->>'title','note',p_body->>'note');end if;
 end if;
 if (select count(*) from public.family_items where author_id=u and created_at>now()-interval '1 hour')>=100 then raise exception 'Trop de suggestions, réessayez plus tard';end if;
 insert into public.family_items(owner_id,author_id,permission,body) values(p_owner,u,p_permission,p_body) returning id into new_id;
 return new_id;
end $$;
-- CREATE OR REPLACE preserves the restricted permissions from migration 001.
