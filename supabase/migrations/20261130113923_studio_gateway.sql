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

-- Phase 03/04: private immutable assessment and mission persistence.
create table private.exercise_versions (
 id uuid primary key default gen_random_uuid(),
 code text not null check(code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 version integer not null check(version>0),
 publication_id uuid not null references public.content_publications(revision_id),
 author_id uuid not null references auth.users(id),
 envelope jsonb not null,
 unique(code,version),
 check(jsonb_typeof(envelope)='object' and envelope ?& array['id','version','type','prompt','options']
 and (envelope-array['id','version','type','prompt','options','taskKind','leftItems','slots'])='{}'::jsonb
 and ((envelope->>'type'='matching' and jsonb_typeof(envelope->'leftItems') is not distinct from 'array') or (envelope->>'type'<>'matching' and not(envelope ? 'leftItems')))
 and ((envelope->>'type'='cloze-choice' and jsonb_typeof(envelope->'slots') is not distinct from 'array') or (envelope->>'type'<>'cloze-choice' and not(envelope ? 'slots')))
 and (not(envelope ? 'taskKind') or coalesce(jsonb_typeof(envelope->'taskKind')='string' and
 ((envelope->>'type'='single-choice' and envelope->>'taskKind' in ('true-false','odd-one-out','ipa-pronounced-differently','ipa-stressed-syllable','reading-comprehension')) or
 (envelope->>'type'='short-answer' and envelope->>'taskKind' in ('fill-in-blank','word-form','sentence-transformation','sentence-combining','proofreading','trios')) or
 (envelope->>'type'='multi-blank' and envelope->>'taskKind'='open-cloze')),false))
 and (envelope->>'id') is not distinct from code
 and (envelope->'version') is not distinct from to_jsonb(version)
 and coalesce(envelope->>'type' in ('single-choice','short-answer','multiple-answer','sentence-order','matching','multi-blank','cloze-choice','gapped-text'),false)
 and jsonb_typeof(envelope->'prompt')='string' and jsonb_typeof(envelope->'options')='array')
);
create index exercise_versions_publication_idx on private.exercise_versions(publication_id);
create table private.exercise_answer_keys (
 exercise_id uuid primary key references private.exercise_versions(id),
 answer_key jsonb not null check(jsonb_typeof(answer_key)='object')
);
-- Independent exercise review on immutable question + answer-key versions.
create index exercise_versions_author_idx on private.exercise_versions(author_id);
create table private.exercise_reviews (
 exercise_id uuid primary key references private.exercise_versions(id),
 reviewer_id uuid not null references auth.users(id),
 decision text not null check(decision in ('approve','reject')),
 note text not null check(char_length(btrim(note)) between 1 and 1000),
 reviewed_at timestamptz not null default now()
);
create index exercise_reviews_reviewer_idx on private.exercise_reviews(reviewer_id);
create table private.exercise_retirements (
 exercise_id uuid primary key references private.exercise_versions(id),
 actor_id uuid not null references auth.users(id),
 note text not null check(char_length(btrim(note)) between 1 and 1000),
 retired_at timestamptz not null default now()
);
create index exercise_retirements_actor_idx on private.exercise_retirements(actor_id);

-- Operator-only insertion is still used for draft exercise authoring. Check the
-- attribution rather than silently assigning the passage's author.
create function private.exercise_validate_author() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform 1 from private.user_roles where user_id=new.author_id and role in ('editor','admin') for share;
 if not found then raise exception 'exercise author required' using errcode='42501'; end if;
 return new;
end
$$;
create trigger validate_exercise_author before insert on private.exercise_versions
for each row execute function private.exercise_validate_author();

-- The trusted reviewer must have a live authenticated admin session. The
-- function is not callable from PostgREST or by learners.
create function private.exercise_assert_reviewer(p_actor uuid,p_session uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform 1 from auth.users u where u.id=p_actor and not coalesce(u.is_anonymous,true)
 and (u.banned_until is null or u.banned_until<=now()) for share;
 if not found then raise exception 'reviewer not permitted' using errcode='42501'; end if;
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_actor and (s.not_after is null or s.not_after>now()) for share;
 if not found then raise exception 'reviewer session required' using errcode='42501'; end if;
 perform 1 from private.user_roles where user_id=p_actor and role='admin' for share;
 if not found then raise exception 'reviewer role required' using errcode='42501'; end if;
end
$$;

-- Validate the structural binding before approval. Correctness and pedagogy
-- still require an independent human reviewer; this is not a second scorer.
create function private.exercise_validate_key(p_exercise uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
declare e private.exercise_versions%rowtype; k jsonb; opts jsonb; kind text; items jsonb; field_name text; key_vector jsonb; slot_count integer; slot_answers jsonb; slot_index integer;
begin
 select * into strict e from private.exercise_versions where id=p_exercise;
 select answer_key into strict k from private.exercise_answer_keys where exercise_id=p_exercise;
 kind:=e.envelope->>'type'; opts:=e.envelope->'options';
 if e.envelope->>'taskKind'='reading-comprehension' and not exists(
  select 1 from private.content_revisions c join private.learning_objectives o on o.id=c.objective_id
  join public.content_publications p on p.revision_id=c.id
  where c.id=e.publication_id and o.skill='reading' and char_length(btrim(p.body))>0
 ) then raise exception 'reading publication required' using errcode='23514'; end if;
 if e.envelope->>'taskKind'='true-false' and opts is distinct from '[{"id":"true","label":"True"},{"id":"false","label":"False"}]'::jsonb then
  raise exception 'invalid true-false options' using errcode='23514'; end if;
 if e.envelope->>'taskKind'='fill-in-blank' and (strpos(e.envelope->>'prompt','____')>0 or cardinality(string_to_array(e.envelope->>'prompt','___'))<>2) then
  raise exception 'one blank required' using errcode='23514'; end if;
 if e.envelope->>'taskKind'='trios' and (strpos(e.envelope->>'prompt','____')>0 or cardinality(string_to_array(e.envelope->>'prompt','___'))<>4) then
  raise exception 'three blanks required' using errcode='23514'; end if;
 if char_length(btrim(e.envelope->>'prompt')) not between 1 and 1000
 or char_length(e.envelope->>'prompt')>1000
 or k->>'exerciseId' is distinct from e.code
 or k->'version' is distinct from to_jsonb(e.version)
 or k->>'type' is distinct from kind
 then raise exception 'invalid exercise key binding' using errcode='23514'; end if;
 if kind='single-choice' then
  if jsonb_array_length(opts) not between 2 and 6
  or not (k ?& array['exerciseId','version','type','correctOptionId'])
  or (k-array['exerciseId','version','type','correctOptionId'])<>'{}'::jsonb
  or jsonb_typeof(k->'correctOptionId') is distinct from 'string'
  then raise exception 'invalid choice key' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(opts) o where jsonb_typeof(o)<>'object') then
   raise exception 'invalid option object' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(opts) o where not(o ?& array['id','label'])
   or (o-array['id','label'])<>'{}'::jsonb
   or jsonb_typeof(o->'id') is distinct from 'string' or jsonb_typeof(o->'label') is distinct from 'string'
   or o->>'id' !~ '^[a-z0-9][a-z0-9-]{1,79}$'
   or char_length(btrim(o->>'label')) not between 1 and 300 or char_length(o->>'label')>300)
  or (select count(distinct o->>'id') from jsonb_array_elements(opts) o)<>jsonb_array_length(opts)
  or not exists(select 1 from jsonb_array_elements(opts) o where o->>'id'=k->>'correctOptionId')
  then raise exception 'invalid choice options' using errcode='23514'; end if;
 elsif kind in ('multiple-answer','sentence-order','matching','gapped-text') then
  -- Validate option/left item structure independently of the server scorer.
  for items in select opts union all select e.envelope->'leftItems' where kind='matching' loop
   if jsonb_typeof(items) is distinct from 'array' then raise exception 'invalid structured items' using errcode='23514'; end if;
   if jsonb_array_length(items) not between 2 and 6 then raise exception 'invalid structured item count' using errcode='23514'; end if;
   if exists(select 1 from jsonb_array_elements(items) o where jsonb_typeof(o)<>'object') then raise exception 'invalid structured item object' using errcode='23514'; end if;
   if exists(select 1 from jsonb_array_elements(items) o where not(o ?& array['id','label']) or (o-array['id','label'])<>'{}'::jsonb
     or jsonb_typeof(o->'id') is distinct from 'string' or jsonb_typeof(o->'label') is distinct from 'string'
     or o->>'id' !~ '^[a-z0-9][a-z0-9-]{1,23}$'
     or char_length(btrim(o->>'label')) not between 1 and 300 or char_length(o->>'label')>300)
    or (select count(distinct o->>'id') from jsonb_array_elements(items) o)<>jsonb_array_length(items)
   then raise exception 'invalid structured items' using errcode='23514'; end if;
  end loop;
  if kind='matching' and jsonb_array_length(e.envelope->'leftItems')<>jsonb_array_length(opts)
  then raise exception 'mismatched pairs' using errcode='23514'; end if;
  if kind='gapped-text' then
   slot_count:=cardinality(string_to_array(e.envelope->>'prompt','___'))-1;
   if slot_count not between 2 and 4 or strpos(e.envelope->>'prompt','____')>0 or jsonb_array_length(opts)<=slot_count
   then raise exception 'invalid gapped text count' using errcode='23514'; end if;
  end if;
  field_name:=case kind when 'multiple-answer' then 'correctOptionIds' when 'sentence-order' then 'correctOrder' when 'gapped-text' then 'correctGaps' else 'correctMatches' end;
  key_vector:=k->field_name;
  if not(k ?& array['exerciseId','version','type',field_name]) or (k-array['exerciseId','version','type',field_name])<>'{}'::jsonb
   or jsonb_typeof(key_vector) is distinct from 'array'
  then raise exception 'invalid structured key' using errcode='23514'; end if;
  if jsonb_array_length(key_vector) not between 1 and jsonb_array_length(opts)
   or (kind in ('sentence-order','matching') and jsonb_array_length(key_vector)<>jsonb_array_length(opts))
   or (kind='gapped-text' and jsonb_array_length(key_vector)<>slot_count)
   or exists(select 1 from jsonb_array_elements(key_vector) v where jsonb_typeof(v)<>'string'
      or not exists(select 1 from jsonb_array_elements(opts) o where o->>'id'=v#>>'{}'))
   or (select count(distinct v) from jsonb_array_elements(key_vector) v)<>jsonb_array_length(key_vector)
  then raise exception 'invalid structured key vector' using errcode='23514'; end if;
 elsif kind='cloze-choice' then
  slot_count:=cardinality(string_to_array(e.envelope->>'prompt','___'))-1;
  if slot_count not between 2 and 4 or strpos(e.envelope->>'prompt','____')>0 or jsonb_array_length(opts)<>0
   or jsonb_typeof(e.envelope->'slots') is distinct from 'array'
   or not(k ?& array['exerciseId','version','type','correctSlots'])
   or (k-array['exerciseId','version','type','correctSlots'])<>'{}'::jsonb
   or jsonb_typeof(k->'correctSlots') is distinct from 'array'
  then raise exception 'invalid cloze choice key' using errcode='23514'; end if;
  key_vector:=k->'correctSlots';
  if jsonb_array_length(e.envelope->'slots')<>slot_count or jsonb_array_length(key_vector)<>slot_count
  then raise exception 'invalid cloze choice count' using errcode='23514'; end if;
  for slot_index in 0..(slot_count-1) loop
   items:=e.envelope->'slots'->slot_index;
   if jsonb_typeof(items) is distinct from 'array' then raise exception 'invalid cloze slot' using errcode='23514'; end if;
   if jsonb_array_length(items) not between 2 and 6 then raise exception 'invalid cloze item count' using errcode='23514'; end if;
   if exists(select 1 from jsonb_array_elements(items) o where jsonb_typeof(o)<>'object')
   then raise exception 'invalid cloze option object' using errcode='23514'; end if;
   if exists(select 1 from jsonb_array_elements(items) o where not(o ?& array['id','label']) or (o-array['id','label'])<>'{}'::jsonb
     or jsonb_typeof(o->'id') is distinct from 'string' or jsonb_typeof(o->'label') is distinct from 'string'
     or o->>'id' !~ '^[a-z0-9][a-z0-9-]{1,23}$'
     or char_length(btrim(o->>'label')) not between 1 and 300 or char_length(o->>'label')>300)
    or (select count(distinct o->>'id') from jsonb_array_elements(items) o)<>jsonb_array_length(items)
    or jsonb_typeof(key_vector->slot_index) is distinct from 'string'
    or not exists(select 1 from jsonb_array_elements(items) o where o->>'id'=(key_vector->>slot_index))
   then raise exception 'invalid cloze option or key' using errcode='23514'; end if;
  end loop;
 elsif kind='multi-blank' then
  slot_count:=cardinality(string_to_array(e.envelope->>'prompt','___'))-1;
  if slot_count not between 2 and 4 or strpos(e.envelope->>'prompt','____')>0 or jsonb_array_length(opts)<>0
  or not(k ?& array['exerciseId','version','type','acceptedSlots'])
  or (k-array['exerciseId','version','type','acceptedSlots'])<>'{}'::jsonb
  or jsonb_typeof(k->'acceptedSlots') is distinct from 'array'
  then raise exception 'invalid multi-blank key' using errcode='23514'; end if;
  if jsonb_array_length(k->'acceptedSlots')<>slot_count then raise exception 'slot count mismatch' using errcode='23514'; end if;
  for slot_answers in select value from jsonb_array_elements(k->'acceptedSlots') loop
   if jsonb_typeof(slot_answers) is distinct from 'array' then raise exception 'invalid slot alternatives' using errcode='23514'; end if;
   if jsonb_array_length(slot_answers) not between 1 and 8 or exists(
     select 1 from jsonb_array_elements(slot_answers) v where jsonb_typeof(v)<>'string'
      or char_length(btrim(v#>>'{}')) not between 1 and 60 or char_length(v#>>'{}')>60 or (v#>>'{}') ~ '[[:cntrl:]]')
   then raise exception 'invalid slot alternatives' using errcode='23514'; end if;
  end loop;
 elsif kind='short-answer' then
  if jsonb_array_length(opts)<>0 or not(k ?& array['exerciseId','version','type','acceptedAnswers'])
  or (k-array['exerciseId','version','type','acceptedAnswers'])<>'{}'::jsonb
  or jsonb_typeof(k->'acceptedAnswers') is distinct from 'array'
  then raise exception 'invalid short answer key' using errcode='23514'; end if;
  if jsonb_array_length(k->'acceptedAnswers') not between 1 and 16
  or exists(select 1 from jsonb_array_elements(k->'acceptedAnswers') v
    where jsonb_typeof(v)<>'string' or char_length(btrim(v#>>'{}')) not between 1 and 500 or char_length(v#>>'{}')>500)
  then raise exception 'invalid accepted answers' using errcode='23514'; end if;
 else raise exception 'unknown exercise type' using errcode='23514';
 end if;
end
$$;
create function private.exercise_review(p_actor uuid,p_session uuid,p_exercise uuid,p_decision text,p_note text)
returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare e private.exercise_versions%rowtype;
begin
 perform private.exercise_assert_reviewer(p_actor,p_session);
 select * into strict e from private.exercise_versions where id=p_exercise for update;
 if e.author_id=p_actor then raise exception 'self review denied' using errcode='42501'; end if;
 if p_decision='approve' then
  perform 1 from public.content_active_publications where revision_id=e.publication_id for share;
  if not found then raise exception 'publication unavailable' using errcode='55000'; end if;
  perform private.exercise_validate_key(e.id);
 end if;
 insert into private.exercise_reviews(exercise_id,reviewer_id,decision,note) values(e.id,p_actor,p_decision,p_note);
 return e.id;
end
$$;
create function private.exercise_retire(p_actor uuid,p_session uuid,p_exercise uuid,p_note text)
returns uuid language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform private.exercise_assert_reviewer(p_actor,p_session);
 perform 1 from private.exercise_versions where id=p_exercise for update;
 if not found then raise exception 'exercise unavailable' using errcode='55000'; end if;
 if not exists(select 1 from private.exercise_reviews where exercise_id=p_exercise and decision='approve')
 then raise exception 'approved exercise required' using errcode='55000'; end if;
 insert into private.exercise_retirements(exercise_id,actor_id,note) values(p_exercise,p_actor,p_note)
 on conflict(exercise_id) do nothing;
 return p_exercise;
end
$$;

-- Read-only list predicate; transactional operations lock exercise rows in a
-- deterministic order and then lock their active source registry rows.
create function private.learning_exercises_available(p_ids uuid[]) returns boolean
language sql security invoker set search_path=pg_catalog as $$
 select cardinality(p_ids)>0 and
 (select count(*) from private.exercise_versions e
 join private.exercise_reviews r on r.exercise_id=e.id and r.decision='approve'
 join public.content_active_publications p on p.revision_id=e.publication_id
 where e.id=any(p_ids) and not exists(select 1 from private.exercise_retirements w where w.exercise_id=e.id))=cardinality(p_ids)
$$;
create function private.learning_require_available(p_ids uuid[]) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform 1 from private.exercise_versions e where e.id=any(p_ids) order by e.id for share;
 perform 1 from public.content_active_publications p where p.revision_id in
 (select e.publication_id from private.exercise_versions e where e.id=any(p_ids)) order by p.revision_id for share;
 if not coalesce(private.learning_exercises_available(p_ids),false)
 then raise exception 'mission unavailable' using errcode='55000'; end if;
end
$$;
revoke all on function private.exercise_validate_author(),private.exercise_assert_reviewer(uuid,uuid),private.exercise_validate_key(uuid),
private.exercise_review(uuid,uuid,uuid,text,text),private.exercise_retire(uuid,uuid,uuid,text),
private.learning_exercises_available(uuid[]),private.learning_require_available(uuid[]) from public,anon,authenticated,service_role;
grant execute on function private.exercise_review(uuid,uuid,uuid,text,text),private.exercise_retire(uuid,uuid,uuid,text) to smart_english_studio_gateway;

create table private.mission_versions (
 id uuid primary key default gen_random_uuid(),
 code text not null check(code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 version integer not null check(version>0),
 title text not null check(char_length(btrim(title)) between 1 and 200),
 exercise_ids uuid[] not null check(cardinality(exercise_ids) between 1 and 30 and array_ndims(exercise_ids)=1 and array_lower(exercise_ids,1)=1 and array_position(exercise_ids,null) is null),
 unique(code,version)
);
create function private.learning_validate_mission() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if (select count(distinct x) from unnest(new.exercise_ids) x)<>cardinality(new.exercise_ids)
 or (select count(*) from private.exercise_versions e join private.exercise_answer_keys k on k.exercise_id=e.id where e.id=any(new.exercise_ids))<>cardinality(new.exercise_ids)
 then raise exception 'invalid mission steps' using errcode='23514'; end if;
 perform private.learning_require_available(new.exercise_ids);
 return new;
end
$$;
create trigger validate_mission before insert on private.mission_versions for each row execute function private.learning_validate_mission();
create table private.mission_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 mission_id uuid not null references private.mission_versions(id),
 step_index integer not null default 0 check(step_index>=0),
 revision integer not null default 0 check(revision>=0),
 completed_at timestamptz,
 unique(user_id,mission_id)
);
create index mission_sessions_mission_idx on private.mission_sessions(mission_id);
create table private.exercise_attempts (
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references private.mission_sessions(id),
 exercise_id uuid not null references private.exercise_versions(id),
 idempotency_key uuid not null,
 expected_revision integer not null check(expected_revision>=0),
 response text not null check(char_length(response)<=500 and char_length(btrim(response))>=1),
 correct boolean not null,
 scoring_model text not null check(scoring_model='deterministic-v1'),
 resulting_revision integer not null check(resulting_revision=expected_revision+1),
 resulting_step_index integer not null check(resulting_step_index>=0),
 completed boolean not null,
 created_at timestamptz not null default now(),
 unique(session_id,idempotency_key),unique(session_id,expected_revision)
);
create index exercise_attempts_exercise_idx on private.exercise_attempts(exercise_id);
create table private.assessment_evidence (
 attempt_id uuid primary key references private.exercise_attempts(id),
 objective_id uuid not null references private.learning_objectives(id),
 support text not null check(support='independent'),
 correct boolean not null,
 created_at timestamptz not null default now()
);
create index assessment_evidence_objective_idx on private.assessment_evidence(objective_id);
create table private.mission_rewards (
 session_id uuid primary key references private.mission_sessions(id),
 points integer not null check(points=1),
 created_at timestamptz not null default now()
);
do $acl$
declare t text;
begin
 foreach t in array array['exercise_versions','exercise_answer_keys','exercise_reviews','exercise_retirements','mission_versions','mission_sessions','exercise_attempts','assessment_evidence','mission_rewards']
 loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
  if t<>'mission_sessions' then
   execute format('create trigger learning_immutable before update or delete on private.%I for each row execute function private.studio_immutable()',t);
  end if;
 end loop;
end
$acl$;
do $role$
begin
 if not exists(select 1 from pg_roles where rolname='smart_english_learning_gateway') then
  create role smart_english_learning_gateway nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
 end if;
 if exists(select 1 from pg_roles where rolname='smart_english_learning_gateway' and
 (rolcanlogin or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls))
 or exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname='smart_english_learning_gateway')
 then raise exception 'unexpected learning gateway role'; end if;
end
$role$;
grant usage on schema private to smart_english_learning_gateway;
-- Only a trusted server with verified user and session may use these functions.
create function private.learning_assert_actor(p_actor uuid,p_auth_session uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform 1 from auth.users u where u.id=p_actor and not coalesce(u.is_anonymous,true) and (u.banned_until is null or u.banned_until<=now()) for share;
 if not found then raise exception 'user not permitted' using errcode='42501'; end if;
 perform 1 from auth.sessions s where s.id=p_auth_session and s.user_id=p_actor and (s.not_after is null or s.not_after>now()) for share;
 if not found then raise exception 'session not permitted' using errcode='42501'; end if;
 perform 1 from private.user_roles where user_id=p_actor and role='student' for share;
 if not found then raise exception 'student required' using errcode='42501'; end if;
end
$$;
create function private.learning_start(p_actor uuid,p_auth_session uuid,p_mission uuid) returns uuid
language plpgsql security definer set search_path=pg_catalog as $$
declare m private.mission_versions%rowtype; sid uuid;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 select * into strict m from private.mission_versions where id=p_mission;
 perform private.learning_require_available(m.exercise_ids);
 insert into private.mission_sessions(user_id,mission_id) values(p_actor,p_mission) on conflict(user_id,mission_id) do nothing;
 select id into strict sid from private.mission_sessions where user_id=p_actor and mission_id=p_mission;
 return sid;
end
$$;
create function private.learning_prepare(p_actor uuid,p_auth_session uuid,p_session uuid,p_expected integer,p_key uuid,p_response text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s private.mission_sessions%rowtype; m private.mission_versions%rowtype; e private.exercise_versions%rowtype; a private.exercise_attempts%rowtype; k jsonb;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 if p_key is null or p_expected is null or p_expected<0 or p_response is null or char_length(btrim(p_response)) not between 1 and 500 or char_length(p_response)>500
 then raise exception 'invalid attempt' using errcode='22023'; end if;
 select * into s from private.mission_sessions where id=p_session and user_id=p_actor;
 if not found then raise exception 'session ownership required' using errcode='42501'; end if;
 select * into a from private.exercise_attempts where session_id=s.id and idempotency_key=p_key;
 if found then
  if a.expected_revision<>p_expected or a.response<>p_response then raise exception 'idempotency conflict' using errcode='55000'; end if;
  return jsonb_build_object('kind','receipt','attemptId',a.id,'correct',a.correct,'revision',a.resulting_revision,'stepIndex',a.resulting_step_index,'completed',a.completed);
 end if;
 if s.revision<>p_expected or s.completed_at is not null then raise exception 'stale progress' using errcode='55000'; end if;
 select * into strict m from private.mission_versions where id=s.mission_id;
 select * into strict e from private.exercise_versions where id=m.exercise_ids[s.step_index+1];
 perform private.learning_require_available(m.exercise_ids);
 select answer_key into strict k from private.exercise_answer_keys where exercise_id=e.id;
 return jsonb_build_object('kind','score','exerciseId',e.id,'exercise',e.envelope,'answerKey',k);
end
$$;
create function private.learning_commit(p_actor uuid,p_auth_session uuid,p_session uuid,p_expected integer,p_key uuid,p_response text,p_exercise uuid,p_correct boolean,p_model text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s private.mission_sessions%rowtype; m private.mission_versions%rowtype; e private.exercise_versions%rowtype; a private.exercise_attempts%rowtype; prep jsonb; objective uuid; next_index integer; done boolean;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 select * into s from private.mission_sessions where id=p_session and user_id=p_actor for update;
 if not found then raise exception 'session ownership required' using errcode='42501'; end if;
 prep:=private.learning_prepare(p_actor,p_auth_session,p_session,p_expected,p_key,p_response);
 if prep->>'kind'='receipt' then
  select * into strict a from private.exercise_attempts where session_id=s.id and idempotency_key=p_key;
  if a.exercise_id is distinct from p_exercise or a.correct is distinct from p_correct or a.scoring_model is distinct from p_model
  then raise exception 'score receipt conflict' using errcode='55000'; end if;
  return prep;
 end if;
 if (prep->>'exerciseId')::uuid is distinct from p_exercise or p_correct is null or p_model is distinct from 'deterministic-v1'
 then raise exception 'invalid score binding' using errcode='22023'; end if;
 select * into strict m from private.mission_versions where id=s.mission_id;
 select * into strict e from private.exercise_versions where id=p_exercise;
 select objective_id into strict objective from private.content_revisions where id=e.publication_id;
 next_index:=s.step_index+1; done:=next_index=cardinality(m.exercise_ids);
 insert into private.exercise_attempts(session_id,exercise_id,idempotency_key,expected_revision,response,correct,scoring_model,resulting_revision,resulting_step_index,completed)
 values(s.id,e.id,p_key,p_expected,p_response,p_correct,p_model,p_expected+1,next_index,done) returning * into a;
 insert into private.assessment_evidence(attempt_id,objective_id,support,correct) values(a.id,objective,'independent',p_correct);
 update private.mission_sessions set step_index=next_index,revision=p_expected+1,completed_at=case when done then now() else null end where id=s.id;
 if done then insert into private.mission_rewards(session_id,points) values(s.id,1); end if;
 return jsonb_build_object('kind','receipt','attemptId',a.id,'correct',a.correct,'revision',a.resulting_revision,'stepIndex',a.resulting_step_index,'completed',a.completed);
end
$$;
revoke all on function private.learning_validate_mission() from public,anon,authenticated,service_role;
revoke all on function private.learning_assert_actor(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function private.learning_start(uuid,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function private.learning_prepare(uuid,uuid,uuid,integer,uuid,text) from public,anon,authenticated,service_role;
revoke all on function private.learning_commit(uuid,uuid,uuid,integer,uuid,text,uuid,boolean,text) from public,anon,authenticated,service_role;
grant execute on function private.learning_start(uuid,uuid,uuid),private.learning_prepare(uuid,uuid,uuid,integer,uuid,text),private.learning_commit(uuid,uuid,uuid,integer,uuid,text,uuid,boolean,text) to smart_english_learning_gateway;


-- Learner-safe projection. No key, response history, actor ID or private review fields.
create function private.learning_list(p_actor uuid,p_auth_session uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 return coalesce((select jsonb_agg(to_jsonb(q)) from
 (select m.id,m.title,m.version,cardinality(m.exercise_ids) as "stepCount",
 s.id as "sessionId",coalesce(s.step_index,0) as "stepIndex",s.completed_at is not null as completed
 from private.mission_versions m left join private.mission_sessions s on s.mission_id=m.id and s.user_id=p_actor
 where private.learning_exercises_available(m.exercise_ids)
 order by m.code,m.version desc limit 100) q),'[]'::jsonb);
end
$$;
create function private.learning_state(p_actor uuid,p_auth_session uuid,p_session uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare s private.mission_sessions%rowtype; m private.mission_versions%rowtype; e private.exercise_versions%rowtype; a private.exercise_attempts%rowtype; passage text;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 select * into s from private.mission_sessions where id=p_session and user_id=p_actor for share;
 if not found then raise exception 'session ownership required' using errcode='42501'; end if;
 select * into strict m from private.mission_versions where id=s.mission_id;
 perform private.learning_require_available(m.exercise_ids);
 select * into a from private.exercise_attempts where session_id=s.id and resulting_revision=s.revision;
 if s.completed_at is null then
  select * into strict e from private.exercise_versions where id=m.exercise_ids[s.step_index+1];
  select body into strict passage from public.content_publications where revision_id=e.publication_id;
 end if;
 return jsonb_build_object('sessionId',s.id,'title',m.title,'revision',s.revision,
 'stepIndex',s.step_index,'stepCount',cardinality(m.exercise_ids),'completed',s.completed_at is not null,
 'exercise',e.envelope,'passage',passage,'lastCorrect',a.correct);
end
$$;
revoke all on function private.learning_list(uuid,uuid),private.learning_state(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.learning_list(uuid,uuid),private.learning_state(uuid,uuid,uuid) to smart_english_learning_gateway;


-- Staff-only exercise authoring and mission assembly. Same verified-session trust
-- boundary as the Studio gateway; never grants direct table access.
create function private.exercise_studio_call(p_actor uuid,p_session uuid,p_command jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare admin_ok boolean; op text; allowed text[]; e jsonb; k jsonb; ids uuid[]; code_value text; ver integer; pub uuid; result_id uuid;
begin
 perform 1 from auth.users u where u.id=p_actor and not coalesce(u.is_anonymous,true)
 and (u.banned_until is null or u.banned_until<=now()) for share;
 if not found then raise exception 'user not permitted' using errcode='42501'; end if;
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_actor and (s.not_after is null or s.not_after>now()) for share;
 if not found then raise exception 'session not permitted' using errcode='42501'; end if;
 perform 1 from private.user_roles where user_id=p_actor and role in ('editor','admin') for share;
 if not found then raise exception 'staff required' using errcode='42501'; end if;
 select exists(select 1 from private.user_roles where user_id=p_actor and role='admin') into admin_ok;
 if jsonb_typeof(p_command) is distinct from 'object' or pg_column_size(p_command)>24000 then
  raise exception 'invalid command' using errcode='22023'; end if;
 op:=p_command->>'action';
 allowed:=case op when 'list' then array['action']
 when 'submit' then array['action','publicationId','exercise','answerKey']
 when 'review' then array['action','exerciseId','decision','note']
 when 'retire' then array['action','exerciseId','note']
 when 'mission' then array['action','code','version','title','exerciseIds'] else null end;
 if allowed is null or not(p_command ?& allowed) or (p_command-allowed)<>'{}'::jsonb then
  raise exception 'invalid command fields' using errcode='22023'; end if;
 if op='list' then
  return jsonb_build_object('role',case when admin_ok then 'admin' else 'editor' end,
  'publications',coalesce((select jsonb_agg(to_jsonb(q)) from
    (select p.revision_id as id,p.title,p.version from public.content_publications p
     join public.content_active_publications a on a.revision_id=p.revision_id order by p.published_at desc,p.revision_id limit 100) q),'[]'::jsonb),
  'exercises',coalesce((select jsonb_agg(to_jsonb(q)) from
    (select v.id,v.code,v.version,v.envelope as exercise,key.answer_key as "answerKey",v.author_id=p_actor as own,
     case when v.envelope->>'taskKind'='reading-comprehension' and a.revision_id is not null then cp.body else null end as "readingPassage",
     case when w.exercise_id is not null then 'retired' when r.decision='reject' then 'rejected'
      when a.revision_id is null then 'unavailable' when r.decision='approve' then 'approved' else 'draft' end as status
     from private.exercise_versions v join private.exercise_answer_keys key on key.exercise_id=v.id
     left join private.exercise_reviews r on r.exercise_id=v.id left join private.exercise_retirements w on w.exercise_id=v.id
     left join public.content_active_publications a on a.revision_id=v.publication_id
     join public.content_publications cp on cp.revision_id=v.publication_id
     where admin_ok or v.author_id=p_actor order by v.code,v.version desc limit 100) q),'[]'::jsonb),
  'missions',case when admin_ok then coalesce((select jsonb_agg(to_jsonb(q)) from
   (select id,code,version,title,cardinality(exercise_ids) as "stepCount",
    private.learning_exercises_available(exercise_ids) as available from private.mission_versions order by code,version desc limit 100) q),'[]'::jsonb) else '[]'::jsonb end);
 end if;
 if op='submit' then
  e:=p_command->'exercise'; k:=p_command->'answerKey';
  if jsonb_typeof(e) is distinct from 'object' or jsonb_typeof(k) is distinct from 'object'
  or jsonb_typeof(e->'id') is distinct from 'string' or jsonb_typeof(e->'version') is distinct from 'number'
  or (e->>'version') !~ '^[1-9][0-9]{0,9}$' or jsonb_typeof(p_command->'publicationId') is distinct from 'string'
  then raise exception 'invalid exercise' using errcode='22023'; end if;
  code_value:=e->>'id'; ver:=(e->>'version')::integer; pub:=(p_command->>'publicationId')::uuid;
  perform pg_advisory_xact_lock(hashtextextended('exercise-version:'||code_value,0));
  if not admin_ok and exists(select 1 from private.exercise_versions v where v.code=code_value and v.author_id<>p_actor)
  then raise exception 'exercise ownership required' using errcode='42501'; end if;
  if ver::bigint<>(select coalesce(max(v.version),0)::bigint+1 from private.exercise_versions v where v.code=code_value)
  then raise exception 'version conflict' using errcode='55000'; end if;
  perform 1 from public.content_active_publications where revision_id=pub for share;
  if not found then raise exception 'publication unavailable' using errcode='55000'; end if;
  insert into private.exercise_versions(code,version,publication_id,author_id,envelope) values(code_value,ver,pub,p_actor,e) returning id into result_id;
  insert into private.exercise_answer_keys(exercise_id,answer_key) values(result_id,k);
  perform private.exercise_validate_key(result_id);
  return jsonb_build_object('id',result_id);
 end if;
 if not admin_ok then raise exception 'admin required' using errcode='42501'; end if;
 if op='review' then
  result_id:=private.exercise_review(p_actor,p_session,(p_command->>'exerciseId')::uuid,p_command->>'decision',p_command->>'note');
 elsif op='retire' then
  result_id:=private.exercise_retire(p_actor,p_session,(p_command->>'exerciseId')::uuid,p_command->>'note');
 elsif op='mission' then
  if jsonb_typeof(p_command->'exerciseIds') is distinct from 'array'
  or jsonb_typeof(p_command->'version') is distinct from 'number'
  or (p_command->>'version') !~ '^[1-9][0-9]{0,9}$'
  or jsonb_typeof(p_command->'code') is distinct from 'string' or jsonb_typeof(p_command->'title') is distinct from 'string'
  then raise exception 'invalid mission' using errcode='22023'; end if;
  if jsonb_array_length(p_command->'exerciseIds') not between 1 and 30
  or exists(select 1 from jsonb_array_elements(p_command->'exerciseIds') x where jsonb_typeof(x)<>'string')
  then raise exception 'invalid mission steps' using errcode='22023'; end if;
  select array_agg(x.value::uuid order by x.ord) into ids from jsonb_array_elements_text(p_command->'exerciseIds') with ordinality x(value,ord);
  code_value:=p_command->>'code'; ver:=(p_command->>'version')::integer;
  perform pg_advisory_xact_lock(hashtextextended('mission-version:'||code_value,0));
  if ver::bigint<>(select coalesce(max(v.version),0)::bigint+1 from private.mission_versions v where v.code=code_value)
  then raise exception 'version conflict' using errcode='55000'; end if;
  insert into private.mission_versions(code,version,title,exercise_ids) values(code_value,ver,btrim(p_command->>'title'),ids) returning id into result_id;
 end if;
 return jsonb_build_object('id',result_id);
end
$$;
revoke all on function private.exercise_studio_call(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.exercise_studio_call(uuid,uuid,jsonb) to smart_english_studio_gateway;

-- Phase 05A: internal, session-bound, bounded objective snapshot.
-- One SELECT snapshot; never present a truncated result as complete.
create function private.learning_objective_evidence(p_actor uuid,p_auth_session uuid,p_objective uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare result jsonb;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 if p_objective is null then raise exception 'invalid objective' using errcode='22023'; end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q."attemptId"),'[]'::jsonb) into result
 from (
  select a.id as "attemptId",s.user_id as "learnerId",ev.objective_id as "objectiveId",
   x.id as "exerciseVersionId",ev.support,ev.correct
  from private.mission_sessions s
  join private.exercise_attempts a on a.session_id=s.id
  join private.assessment_evidence ev on ev.attempt_id=a.id
  join private.exercise_versions x on x.id=a.exercise_id
  join private.content_revisions cr on cr.id=x.publication_id and cr.objective_id=ev.objective_id
  where s.user_id=p_actor and ev.objective_id=p_objective
  order by a.id limit 10001
 ) q;
 if jsonb_array_length(result)>10000 then raise exception 'objective snapshot exceeds limit' using errcode='54000'; end if;
 return result;
end
$$;
revoke all on function private.learning_objective_evidence(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.learning_objective_evidence(uuid,uuid,uuid) to smart_english_learning_gateway;

commit;
