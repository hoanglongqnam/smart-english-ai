-- Batch 01 / Phase 02B2b: private trusted-server gateway, never exposed in PostgREST.
begin;
do $role$
begin
 if not exists(select 1 from pg_roles where rolname='smart_english_studio_gateway') then
  create role smart_english_studio_gateway nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
 end if;
 if exists(select 1 from pg_roles where rolname='smart_english_studio_gateway' and
  (rolcanlogin or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls))
  or exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname='smart_english_studio_gateway') then
  raise exception 'Unexpected studio gateway role';
 end if;
end
$role$;
grant usage on schema private to smart_english_studio_gateway;

-- Direct DB connection has no user JWT context. The trusted server verifies the
-- access token with Auth and supplies its user/session IDs; the DB checks both
-- against live Auth rows and locks current role grants before each operation.
-- No arbitrary SQL, no direct table grants, no user-facing SECURITY DEFINER RPC.
create function private.studio_gateway_call(p_actor uuid,p_session uuid,p_command jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 op text; allowed text[]; admin_ok boolean; item uuid; next_version integer; rev uuid;
begin
 if p_actor is null or p_session is null then
  raise exception 'session required' using errcode='42501';
 end if;
 perform 1 from auth.users u where u.id=p_actor and not coalesce(u.is_anonymous,true)
  and (u.banned_until is null or u.banned_until<=now()) for share;
 if not found then raise exception 'user not permitted' using errcode='42501'; end if;
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_actor
  and (s.not_after is null or s.not_after>now()) for share;
 if not found then raise exception 'session not permitted' using errcode='42501'; end if;
 perform 1 from private.user_roles where user_id=p_actor and role in ('editor','admin') for share;
 if not found then raise exception 'studio role required' using errcode='42501'; end if;
 select exists(select 1 from private.user_roles where user_id=p_actor and role='admin') into admin_ok;
 if jsonb_typeof(p_command) is distinct from 'object' or pg_column_size(p_command)>24000 then
  raise exception 'invalid command' using errcode='22023';
 end if;
 op:=p_command->>'action';
 allowed:=case op
  when 'list' then array['action']
  when 'submit' then array['action','itemCode','version','sourceId','objectiveId','title','body']
  when 'review' then array['action','revisionId','dimension','decision','note']
  when 'publish' then array['action','revisionId']
  when 'withdraw' then array['action','revisionId','note']
  else null end;
 if allowed is null or not (p_command ?& allowed) or (p_command-allowed)<>'{}'::jsonb then
  raise exception 'invalid command fields' using errcode='22023';
 end if;
 if exists(select 1 from jsonb_each(p_command) e where
    (e.key='version' and jsonb_typeof(e.value)<>'number') or
    (e.key<>'version' and jsonb_typeof(e.value)<>'string')) then
  raise exception 'invalid command type' using errcode='22023';
 end if;
 if op='list' then
  return jsonb_build_object('role',case when admin_ok then 'admin' else 'editor' end,
   'sources',coalesce((select jsonb_agg(to_jsonb(s)) from
     (select id,title,rights_status from private.content_sources order by title,id limit 100) s),'[]'::jsonb),
   'objectives',coalesce((select jsonb_agg(to_jsonb(o)) from
     (select id,statement,target_cefr,skill from private.learning_objectives order by code,id limit 100) o),'[]'::jsonb),
   'revisions',coalesce((select jsonb_agg(to_jsonb(q)) from
     (select v.id,i.code,v.version,v.title,v.body,v.author_id=p_actor as own,
       case when w.revision_id is not null then 'withdrawn'
            when a.revision_id is not null then 'published'
            when exists(select 1 from private.content_reviews rr where rr.revision_id=v.id and rr.decision='reject') then 'rejected'
            when (select count(*) from private.content_reviews rr where rr.revision_id=v.id and rr.decision='approve')=2 then 'approved'
            else 'draft' end as status,
       coalesce((select jsonb_object_agg(rr.dimension,rr.decision) from private.content_reviews rr where rr.revision_id=v.id),'{}'::jsonb) as reviews
      from private.content_revisions v join private.content_items i on i.id=v.item_id
      left join public.content_active_publications a on a.revision_id=v.id
      left join private.content_withdrawals w on w.revision_id=v.id
      where admin_ok or v.author_id=p_actor
      order by v.created_at desc,v.id limit 100) q),'[]'::jsonb));
 end if;
 if op='submit' then
  if (p_command->>'version')!~'^[1-9][0-9]{0,9}$' or (p_command->>'version')::numeric>2147483647 then
   raise exception 'invalid version' using errcode='22023';
  end if;
  -- Item lock serializes concurrent version allocation. Editors cannot append
  -- to another author's item, even if they guess its code.
  insert into private.content_items(code) values(p_command->>'itemCode') on conflict(code) do nothing;
  select id into strict item from private.content_items where code=p_command->>'itemCode' for update;
  if not admin_ok and exists(select 1 from private.content_revisions where item_id=item and author_id<>p_actor) then
   raise exception 'item ownership required' using errcode='42501';
  end if;
  select coalesce(max(version),0)+1 into next_version from private.content_revisions where item_id=item;
  if (p_command->>'version')::integer<>next_version then raise exception 'version conflict' using errcode='55000'; end if;
  rev:=private.studio_submit(p_actor,p_command->>'itemCode',next_version,(p_command->>'sourceId')::uuid,
    (p_command->>'objectiveId')::uuid,btrim(p_command->>'title'),btrim(p_command->>'body'));
  return jsonb_build_object('revisionId',rev);
 end if;
 if not admin_ok then raise exception 'admin required' using errcode='42501'; end if;
 rev:=(p_command->>'revisionId')::uuid;
 if op='review' then
  perform private.studio_review(p_actor,rev,p_command->>'dimension',p_command->>'decision',btrim(p_command->>'note'));
 elsif op='publish' then
  perform private.studio_publish(p_actor,rev);
 elsif op='withdraw' then
  perform private.studio_withdraw(p_actor,rev,btrim(p_command->>'note'));
 end if;
 return jsonb_build_object('revisionId',rev);
end
$$;
revoke all on function private.studio_gateway_call(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.studio_gateway_call(uuid,uuid,jsonb) to smart_english_studio_gateway;
commit;
