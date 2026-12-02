-- Bounded owner approval of the initial curated Grade 6 batch.
-- Existing independent review functions, rights checks and retirement remain intact.
begin;
create table private.grade6_quick_publish_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into private.grade6_quick_publish_config default values;
create table private.grade6_owner_approvals (
 source_id text primary key references private.grade6_intake_drafts(source_id),
 source_digest text not null check(source_digest ~ '^[0-9a-f]{64}$'),
 revision_id uuid not null unique references public.content_publications(revision_id),
 exercise_id uuid not null unique references private.exercise_versions(id),
 actor_id uuid not null references auth.users(id),
 approval_note text not null check(char_length(btrim(approval_note)) between 1 and 500),
 explanation_vi text not null check(char_length(btrim(explanation_vi)) between 25 and 1000),
 approved_at timestamptz not null default now()
);
alter table private.grade6_quick_publish_config enable row level security;
alter table private.grade6_owner_approvals enable row level security;
revoke all on private.grade6_quick_publish_config,private.grade6_owner_approvals from public,anon,authenticated,service_role,smart_english_studio_gateway,smart_english_learning_gateway;
create trigger grade6_owner_approval_immutable before update or delete on private.grade6_owner_approvals for each row execute function private.studio_immutable();

create function private.grade6_quick_status(p_actor uuid,p_session uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform private.exercise_assert_reviewer(p_actor,p_session);
 return jsonb_build_object('enabled',(select enabled from private.grade6_quick_publish_config where singleton),
 'staged',(select count(*) from private.grade6_intake_drafts where source_id like 'gs6-20261201-v1-%'),
 'approved',(select count(*) from private.grade6_owner_approvals),
 'active',(select count(*) from private.grade6_owner_approvals a join public.content_active_publications p on p.revision_id=a.revision_id where not exists(select 1 from private.exercise_retirements w where w.exercise_id=a.exercise_id)),
 'rights',(select rights_status from private.content_sources where source_code='gs6-unit01-intake-v1'));
end
$$;
-- Mapping is limited to the exact curated batch, not inferred from learner data.
create function private.grade6_u01_objective(p_id text) returns text
language sql immutable security invoker set search_path=pg_catalog as $$
select case
 when p_id ~ '^gs6-20261201-v1-mcq-(016|017|019|020|027|029|030)$' then 'gs6-u01-present-simple'
 when p_id = 'gs6-20261201-v1-mcq-021' then 'gs6-u01-present-continuous'
 when p_id ~ '^gs6-20261201-v1-mcq-(018|022|024|025|026)$' or p_id ~ '^gs6-20261201-v1-practice-u01-t004-q(0[1-9]|1[01])$' then 'gs6-u01-collocations'
 when p_id = 'gs6-20261201-v1-mcq-023' then 'gs6-u01-spend-ing'
 when p_id = 'gs6-20261201-v1-mcq-028' then 'gs6-u01-there-be'
 when p_id ~ '^gs6-20261201-v1-practice-u01-t003-q01-0[1-6]$' then 'gs6-u01-people'
 when p_id ~ '^gs6-20261201-v1-practice-u01-t003-q02-(0[7-9]|1[01])$' then 'gs6-u01-sports'
 when p_id ~ '^gs6-20261201-v1-practice-u01-t003-q03-1[2-7]$' then 'gs6-u01-subjects'
 when p_id ~ '^gs6-20261201-v1-practice-u01-t003-q04-(1[89]|2[0-4])$' then 'gs6-u01-school-things' end
$$;
create function private.grade6_quick_publish(p_actor uuid,p_session uuid,p_note text,p_rights_evidence text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare d private.grade6_intake_drafts%rowtype; s private.content_sources%rowtype; r private.content_revisions%rowtype;
 obj uuid; rev uuid; eid uuid; code_value text; opts jsonb; ids uuid[]; group_row record; n integer; evidence text;
begin
 perform private.exercise_assert_reviewer(p_actor,p_session);
 if char_length(btrim(coalesce(p_note,''))) not between 1 and 500 then raise exception 'approval note required' using errcode='22023'; end if;
 perform 1 from private.grade6_quick_publish_config where singleton and enabled for share;
 if not found then raise exception 'quick publish disabled' using errcode='55000'; end if;
 perform pg_advisory_xact_lock(hashtextextended('grade6-owner-publish-v1',0));
 select * into strict s from private.content_sources where source_code='gs6-unit01-intake-v1' and source_version='gs6-20261201-v1' for update;
 if s.rights_status='rejected' then raise exception 'source rejected' using errcode='55000'; end if;
 select count(*) into n from private.grade6_intake_drafts where private.grade6_u01_objective(source_id) is not null;
 if n<>50 then raise exception 'exact 50-item batch required' using errcode='55000'; end if;
 if (select count(*) from private.grade6_owner_approvals)=50 then
  if s.rights_status<>'approved' or exists(select 1 from private.grade6_owner_approvals a left join public.content_active_publications p on p.revision_id=a.revision_id where p.revision_id is null or exists(select 1 from private.exercise_retirements w where w.exercise_id=a.exercise_id)) then
   raise exception 'previous batch no longer active; new review required' using errcode='55000';
  end if;
  return jsonb_build_object('published',50,'missions',4,'reused',true);
 end if;
 if exists(select 1 from private.grade6_owner_approvals) then raise exception 'partial prior approval' using errcode='55000'; end if;
 if s.rights_status='unverified' then
  evidence:=btrim(coalesce(p_rights_evidence,''));
  if char_length(evidence) not between 12 and 500 then raise exception 'owner source-rights attestation required' using errcode='22023'; end if;
  update private.content_sources set rights_status='approved',rights_evidence='Administrator attestation (not independently verified): '||evidence where id=s.id returning * into s;
 end if;
 for d in select * from private.grade6_intake_drafts where private.grade6_u01_objective(source_id) is not null order by source_id loop
  select l.id into strict obj from private.learning_objectives l join private.units u on u.id=l.unit_id join private.curricula cur on cur.id=u.curriculum_id where cur.source_id=s.id and cur.code='gs6-intake' and cur.grade=6 and cur.version=1 and u.code='unit-01' and l.code=private.grade6_u01_objective(d.source_id);
  if (select count(distinct lower(btrim(x))) from unnest(d.options) x)<>4 or d.correct_option not between 1 and 4 then raise exception 'invalid intake key' using errcode='23514'; end if;
  code_value:='gs6-'||left(d.source_digest,32);
  rev:=private.studio_submit(p_actor,code_value,1,s.id,obj,d.source_title,d.prompt);
  select * into strict r from private.content_revisions where id=rev;
  -- No fabricated independent review records: owner approval uses a separate immutable receipt.
  insert into public.content_publications(revision_id,item_code,version,title,body,grade,cefr_code,skill,objective_statement,attribution,source_uri,fingerprint)
  values(rev,code_value,1,r.title,r.body,(r.objective_snapshot->>'grade')::smallint,r.objective_snapshot->>'cefr',r.objective_snapshot->>'skill',r.objective_snapshot->>'statement',s.title,s.source_uri,r.fingerprint);
  -- Stable shuffle prevents the source's grouped correct positions from becoming a hint.
  select jsonb_agg(jsonb_build_object('id','option-'||i,'label',label) order by md5(d.source_digest||':'||i)) into opts from unnest(d.options) with ordinality o(label,i);
  insert into private.exercise_versions(code,version,publication_id,author_id,envelope)
  values(code_value,1,rev,p_actor,jsonb_build_object('id',code_value,'version',1,'type','single-choice','prompt',d.prompt,'options',opts)) returning id into eid;
  insert into private.exercise_answer_keys(exercise_id,answer_key) values(eid,jsonb_build_object('exerciseId',code_value,'version',1,'type','single-choice','correctOptionId','option-'||d.correct_option));
  perform private.exercise_validate_key(eid);
  insert into private.grade6_owner_approvals(source_id,source_digest,revision_id,exercise_id,actor_id,approval_note,explanation_vi) values(d.source_id,d.source_digest,rev,eid,p_actor,btrim(p_note),d.explanation_vi);
  insert into private.exercise_reviews(exercise_id,reviewer_id,decision,note) values(eid,p_actor,'approve','Owner quick approval (not independent): '||btrim(p_note));
 end loop;
 for group_row in select intake.source_title,array_agg(a.exercise_id order by intake.source_id) as exercise_ids
 from private.grade6_owner_approvals a join private.grade6_intake_drafts intake on intake.source_id=a.source_id group by intake.source_title order by intake.source_title loop
  insert into private.mission_versions(code,version,title,exercise_ids) values('gs6-u01-'||left(md5(group_row.source_title),24),1,'Lớp 6 · '||group_row.source_title,group_row.exercise_ids);
 end loop;
 if (select count(*) from private.grade6_owner_approvals)<>50 or (select count(*) from private.mission_versions where code like 'gs6-u01-%')<>4 then raise exception 'batch count mismatch' using errcode='55000'; end if;
 return jsonb_build_object('published',50,'missions',4,'reused',false);
end
$$;
-- Feedback only for the learner's own last committed attempt, never the current key.
create function private.grade6_last_explanation(p_actor uuid,p_session uuid,p_mission_session uuid) returns text
language plpgsql security definer set search_path=pg_catalog as $$
declare result text;
begin
 perform private.learning_assert_actor(p_actor,p_session);
 perform 1 from private.mission_sessions where id=p_mission_session and user_id=p_actor for share;
 if not found then raise exception 'session ownership required' using errcode='42501'; end if;
 select q.explanation_vi into result from private.mission_sessions s join private.exercise_attempts a on a.session_id=s.id and a.resulting_revision=s.revision join private.grade6_owner_approvals q on q.exercise_id=a.exercise_id join public.content_active_publications p on p.revision_id=q.revision_id
 where s.id=p_mission_session and s.user_id=p_actor and not exists(select 1 from private.exercise_retirements w where w.exercise_id=a.exercise_id);
 return result;
end
$$;
revoke all on function private.grade6_u01_objective(text),private.grade6_quick_status(uuid,uuid),private.grade6_quick_publish(uuid,uuid,text,text),private.grade6_last_explanation(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.grade6_quick_status(uuid,uuid),private.grade6_quick_publish(uuid,uuid,text,text) to smart_english_studio_gateway;
grant execute on function private.grade6_last_explanation(uuid,uuid,uuid) to smart_english_learning_gateway;
commit;
