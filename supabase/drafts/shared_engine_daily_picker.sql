-- Local draft. Shared daily picker and start; no automatic enablement.
-- Legacy Garden cannot select or write a canonical vocabulary card.
create or replace function private.fsrs_record_review(p_user uuid,p_word uuid,p_session uuid,p_position smallint,p_day date,p_rating integer)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare old private.fsrs_cards%rowtype; next_state record;
begin
 if exists(select 1 from private.fsrs_review_logs where user_id=p_user and source_session=p_session and source_position=p_position) then return;end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,9341));
 if exists(select 1 from private.recall_cards where learner_id=p_user and vocabulary_entry_id=p_word)
 then raise exception 'shared vocabulary recall already exists' using errcode='55000'; end if;
 select * into old from private.fsrs_cards where user_id=p_user and word_id=p_word for update;
 select * into next_state from private.fsrs_transition(old.stability,old.difficulty,coalesce(p_day-old.last_review_on,0),p_rating);
 insert into private.fsrs_review_logs(user_id,word_id,source_session,source_position,rating,reviewed_on,due_on,stability,difficulty,model_version)
 values(p_user,p_word,p_session,p_position,p_rating,p_day,p_day+next_state.interval_days,next_state.stability,next_state.difficulty,'fsrs6-daily-v1');
 insert into private.fsrs_cards(user_id,word_id,due_on,stability,difficulty,reviews,last_review_on)
 values(p_user,p_word,p_day+next_state.interval_days,next_state.stability,next_state.difficulty,1,p_day)
 on conflict(user_id,word_id) do update set due_on=excluded.due_on,stability=excluded.stability,difficulty=excluded.difficulty,reviews=fsrs_cards.reviews+1,last_review_on=excluded.last_review_on;
end $$;

create or replace function private.vocabulary_pick(u uuid,d date,cap smallint,p_limit integer) returns uuid[]
language plpgsql stable security invoker set search_path=pg_catalog as $$
declare chosen_ids uuid[];
begin
 if p_limit is null or p_limit not between 1 and 50 then raise exception 'invalid vocabulary limit' using errcode='22023';end if;
 -- Due reviews first, then unseen vocabulary; never rehearse not-yet-due cards.
 select array_agg(q.id order by q.priority,q.due_on nulls last,q.ordinal,q.id) into chosen_ids from (
  select w.id,case when c.word_id is not null then 0 else 1 end priority,c.due_on,l.ordinal
  from private.vocabulary_entries w join public.cefr_levels l on l.code=w.cefr_code
  left join private.fsrs_cards c on c.user_id=u and c.word_id=w.id
  where w.review_status='approved' and (c.due_on<=d or (c.word_id is null and l.ordinal<=cap))
   and not exists(select 1 from private.recall_cards rc where rc.learner_id=u and rc.vocabulary_entry_id=w.id)
   and (select count(distinct lower(btrim(w2.meaning_vi))) from private.vocabulary_entries w2
    join public.cefr_levels l2 on l2.code=w2.cefr_code
    where w2.review_status='approved' and l2.ordinal<=greatest(cap,l.ordinal)
     and lower(btrim(w2.meaning_vi))<>lower(btrim(w.meaning_vi)))>=3
  order by priority,c.due_on nulls last,l.ordinal,w.id limit p_limit
 ) q;
 return coalesce(chosen_ids,array[]::uuid[]);
end $$;

create function private.shared_vocabulary_pick(u uuid,p_now timestamptz,cap smallint,p_limit integer) returns uuid[]
language plpgsql stable security invoker set search_path=pg_catalog as $$
declare chosen_ids uuid[]; d date;
begin
 if u is null or p_now is null or not isfinite(p_now) or cap is null or p_limit is null or p_limit not between 1 and 50
 then raise exception 'invalid vocabulary selection' using errcode='22023';end if;
 d:=(p_now at time zone 'Asia/Ho_Chi_Minh')::date;
 select array_agg(q.id order by q.priority,q.due_at nulls last,q.ordinal,q.id) into chosen_ids from (
  select w.id,case when c.revision>0 then 0 else 1 end priority,
   case when c.revision>0 then (c.data->>'dueAt')::timestamptz else null end due_at,l.ordinal
  from private.vocabulary_entries w join public.cefr_levels l on l.code=w.cefr_code
  left join private.recall_cards c on c.learner_id=u and c.vocabulary_entry_id=w.id and c.vocabulary_entry_version=w.version
  where w.review_status='approved'
   and ((c.revision>0 and (c.data->>'dueAt')::timestamptz<=p_now
     and ((c.data->>'lastReviewAt')::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date<d)
    or ((c.id is null or c.revision=0) and l.ordinal<=cap))
   and not exists(select 1 from private.fsrs_cards f where f.user_id=u and f.word_id=w.id)
   and not exists(select 1 from private.fsrs_review_logs f where f.user_id=u and f.word_id=w.id)
   and not exists(select 1 from private.recall_cards other where other.learner_id=u and other.vocabulary_entry_id=w.id and other.vocabulary_entry_version<>w.version)
   and not exists(select 1 from private.recall_cards old join private.exercise_vocabulary_mappings m on old.exercise_id=m.exercise_id
    where old.learner_id=u and m.entry_id=w.id and m.entry_version=w.version)
   and (select count(distinct lower(btrim(w2.meaning_vi))) from private.vocabulary_entries w2
    join public.cefr_levels l2 on l2.code=w2.cefr_code
    where w2.review_status='approved' and l2.ordinal<=greatest(cap,l.ordinal)
     and lower(btrim(w2.meaning_vi))<>lower(btrim(w.meaning_vi)))>=3
  order by priority,due_at nulls last,l.ordinal,w.id limit p_limit
 ) q;
 return coalesce(chosen_ids,array[]::uuid[]);
end $$;
revoke all on function private.shared_vocabulary_pick(uuid,timestamptz,smallint,integer) from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;

-- Explicit restricted server entry; no new public RPC. All five selected
-- words, cards and pinned session items are committed together or not at all.
create function private.shared_garden_start(p_actor uuid,p_auth_session uuid,p_level text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare d date:=garden_api.local_day(); t timestamptz:=now(); sid uuid;cap smallint;
 chosen_ids uuid[];r record; c private.recall_cards%rowtype; opts text[]; distractors text[]; n int:=0; existing boolean;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 select ordinal into cap from public.cefr_levels where code=p_level and code<>'C2';
 if cap is null then raise exception 'invalid garden level' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,9341));
 perform 1 from public.profiles where user_id=p_actor for share;
 if not found then raise exception 'garden profile required' using errcode='42501';end if;
 select shared_recall into existing from private.vocabulary_sessions where user_id=p_actor and local_day=d for update;
 if found then
  if not existing then raise exception 'legacy garden session already started' using errcode='55000';end if;
  return garden_api.snapshot(p_actor,d);
 end if;
 chosen_ids:=private.shared_vocabulary_pick(p_actor,t,cap,5);
 if cardinality(chosen_ids)<>5 then return garden_api.snapshot(p_actor,d)||jsonb_build_object('reason','insufficient_due_or_reviewed_words');end if;
 -- Lock reviewed source rows and recheck eligibility before creating a session.
 perform 1 from private.vocabulary_entries where id=any(chosen_ids) order by id for share;
 if chosen_ids is distinct from private.shared_vocabulary_pick(p_actor,t,cap,5)
 then raise exception 'garden selection changed' using errcode='55000';end if;
 insert into private.vocabulary_sessions(user_id,local_day,cefr_cap,shared_recall) values(p_actor,d,p_level,true) returning id into sid;
 for r in select w.*,l.ordinal from unnest(chosen_ids) with ordinality k(id,ord)
  join private.vocabulary_entries w on w.id=k.id join public.cefr_levels l on l.code=w.cefr_code order by k.ord
 loop
  n:=n+1;
  insert into private.recall_cards(learner_id,vocabulary_entry_id,vocabulary_entry_version,scheduler,data)
   values(p_actor,r.id,r.version,'ts-fsrs@5.4.2/FSRS-6',jsonb_build_object(
    'dueAt',to_char(t at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'lastReviewAt',null,'stability',0,'difficulty',0,'elapsedDays',0,'scheduledDays',0,'reps',0,'lapses',0,'learningSteps',0,'state',0))
   on conflict(learner_id,vocabulary_entry_id,vocabulary_entry_version) where vocabulary_entry_id is not null do nothing;
  select * into strict c from private.recall_cards where learner_id=p_actor and vocabulary_entry_id=r.id and vocabulary_entry_version=r.version for update;
  perform private.shared_recall_require_target(c.id);
  select array_agg(x.meaning_vi) into distractors from (
   select z.meaning_vi from (
    select distinct on(lower(btrim(w2.meaning_vi))) w2.meaning_vi,(w2.part_of_speech=r.part_of_speech) as same_pos
    from private.vocabulary_entries w2 join public.cefr_levels l2 on l2.code=w2.cefr_code
    where w2.review_status='approved' and l2.ordinal<=greatest(cap,r.ordinal)
     and lower(btrim(w2.meaning_vi))<>lower(btrim(r.meaning_vi))
    order by lower(btrim(w2.meaning_vi)),(w2.part_of_speech=r.part_of_speech) desc,w2.id
   ) z order by same_pos desc,random() limit 3
  ) x;
  if cardinality(distractors) is distinct from 3 then raise exception 'garden distractors unavailable' using errcode='55000';end if;
  select array_agg(choice order by random()) into opts from unnest(distractors||array[r.meaning_vi]) as a(choice);
  insert into private.vocabulary_session_items(day_id,position,word_id,prompt,choices,correct_choice,example_en,is_new,shared_entry_version,shared_expected_revision)
  values(sid,n,r.id,r.headword,opts,array_position(opts,r.meaning_vi),r.example_en,c.revision=0,r.version,c.revision);
 end loop;
 return garden_api.snapshot(p_actor,d);
end $$;
revoke all on function private.shared_garden_start(uuid,uuid,text) from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.shared_garden_start(uuid,uuid,text) to smart_english_learning_gateway;
