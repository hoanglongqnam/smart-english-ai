-- Rollback-only candidate. No hosted execution or committed migration yet.
-- Reuse actual content publication, review, exercise, and vocabulary identity.
create table private.reading_rubrics(
 exercise_id uuid primary key references private.exercise_versions(id),
 review_id uuid not null unique default gen_random_uuid(),
 reviewer_id uuid not null references auth.users(id),
 reviewed_at timestamptz not null default now(),
 version text not null default 'reading-rubric-v1' check(version='reading-rubric-v1'),
 dimension text not null check(dimension in ('literal','inference','vocabulary_context')),
 criterion text not null check(char_length(btrim(criterion)) between 1 and 600),
 recall_intent text not null check(recall_intent in ('none','single-vocabulary')),
 check(recall_intent='none' or dimension='vocabulary_context')
);
alter table private.reading_rubrics enable row level security;
revoke all on private.reading_rubrics from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
create trigger reading_rubric_immutable before update or delete on private.reading_rubrics
 for each row execute function private.studio_immutable();

create function private.validate_reading_rubric() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare e private.exercise_versions%rowtype; p public.content_publications%rowtype; mapped boolean; choice boolean;
begin
 perform private.learning_require_available(array[new.exercise_id]);
 select * into strict e from private.exercise_versions where id=new.exercise_id;
 select * into strict p from public.content_publications where revision_id=e.publication_id;
 perform 1 from private.user_roles where user_id=new.reviewer_id and role='admin' for share;
 if not found or e.author_id=new.reviewer_id then
  raise exception 'independent rubric reviewer required' using errcode='42501';
 end if;
 choice:=coalesce(e.envelope->>'type'='single-choice' and e.envelope->>'taskKind'='reading-comprehension',false);
 if p.skill<>'reading' or not (choice or e.envelope->>'type' in ('cloze-choice','gapped-text')
  or coalesce(e.envelope->>'type'='multi-blank' and e.envelope->>'taskKind'='open-cloze',false))
  or (new.recall_intent='single-vocabulary' and not choice) then
  raise exception 'invalid reading interaction or objective' using errcode='22023';
 end if;
 if not exists(select 1 from private.content_reviews r where r.revision_id=p.revision_id and r.dimension='rights' and r.decision='approve') then
  raise exception 'publication rights review required' using errcode='55000';
 end if;
 select exists(select 1 from private.exercise_vocabulary_mappings m join private.vocabulary_entries w on w.id=m.entry_id and w.version=m.entry_version
 where m.exercise_id=e.id and w.review_status='approved') into mapped;
 if (new.recall_intent='single-vocabulary' and not mapped)
  or (new.recall_intent='none' and exists(select 1 from private.exercise_vocabulary_mappings where exercise_id=e.id)) then
  raise exception 'rubric recall mapping conflict' using errcode='55000';
 end if;
 return new;
end $$;
revoke all on function private.validate_reading_rubric() from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
create trigger validate_reading_rubric before insert on private.reading_rubrics
 for each row execute function private.validate_reading_rubric();

-- Restricted server only; actor and live session checked by existing gateway.
-- The rubric criterion remains internal: it may reveal the expected reasoning.
create function private.reading_catalog_entry(p_actor uuid,p_session uuid,p_exercise uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare b private.reading_rubrics%rowtype; e private.exercise_versions%rowtype;
 p public.content_publications%rowtype; r private.content_revisions%rowtype;
 o private.learning_objectives%rowtype; m private.exercise_vocabulary_mappings%rowtype;
 mappings jsonb:='[]'::jsonb;
begin
 perform private.learning_assert_actor(p_actor,p_session);
 if p_exercise is null then raise exception 'exercise required' using errcode='22023';end if;
 perform private.learning_require_available(array[p_exercise]);
 select * into b from private.reading_rubrics where exercise_id=p_exercise for share;
 if not found then raise exception 'reviewed reading rubric required' using errcode='55000';end if;
 select * into strict e from private.exercise_versions where id=p_exercise;
 select * into strict p from public.content_publications where revision_id=e.publication_id;
 select * into strict r from private.content_revisions where id=p.revision_id;
 select * into strict o from private.learning_objectives where id=r.objective_id;
 if p.skill<>'reading' or not exists(select 1 from private.content_reviews cr
 where cr.revision_id=p.revision_id and cr.dimension='rights' and cr.decision='approve') then
  raise exception 'reading publication unavailable' using errcode='55000';
 end if;
 select * into m from private.exercise_vocabulary_mappings where exercise_id=e.id for share;
 if found then
  if b.recall_intent<>'single-vocabulary' then raise exception 'rubric mapping conflict' using errcode='55000';end if;
  perform 1 from private.vocabulary_entries w where w.id=m.entry_id and w.version=m.entry_version and w.review_status='approved' for share;
  if not found then raise exception 'vocabulary target unavailable' using errcode='55000';end if;
  mappings:=jsonb_build_array(jsonb_build_object('exerciseVersionId',e.id,'reviewId',m.review_id,
   'target',jsonb_build_object('kind','vocabulary','entryId',m.entry_id,'version',m.entry_version)));
 elsif b.recall_intent='single-vocabulary' then raise exception 'reviewed mapping required' using errcode='55000';
 end if;
 return jsonb_build_object('record',jsonb_build_object('exerciseVersionId',e.id,'publicationId',p.revision_id,
  'objectiveId',r.objective_id,'objective',jsonb_build_object('code',o.code,'grade',p.grade,'cefr',p.cefr_code,'skill',p.skill,'statement',p.objective_statement),
  'exercise',e.envelope,'rubric',jsonb_build_object('version',b.version,'dimension',b.dimension,'criterion',b.criterion,'recallIntent',b.recall_intent),
  'reviewId',b.review_id,'rightsReview',jsonb_build_object('revisionId',p.revision_id,'dimension','rights')),
  'mappings',mappings,'passage',p.body,'title',p.title);
end $$;
revoke all on function private.reading_catalog_entry(uuid,uuid,uuid) from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.reading_catalog_entry(uuid,uuid,uuid) to smart_english_learning_gateway;
