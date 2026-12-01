begin;
-- Shared engine integration: schema only; release and data cutover require approval.

-- Source: shared_engine_gateway.sql
-- Lab candidate. Do not apply to hosted DB or activate before full integration review.
-- The gateway is private and follows the existing restricted server connection
-- and live actor/session checks. No direct grant on the reviewed mapping table.
create function private.shared_mission_recall_target(p_actor uuid,p_auth_session uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s private.mission_sessions%rowtype; m private.mission_versions%rowtype;
 e_id uuid; mapping private.exercise_vocabulary_mappings%rowtype;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 select * into s from private.mission_sessions where id=p_session and user_id=p_actor for share;
 if not found then raise exception 'session ownership required' using errcode='42501'; end if;
 if s.completed_at is not null then raise exception 'mission completed' using errcode='55000'; end if;
 select * into strict m from private.mission_versions where id=s.mission_id;
 perform private.learning_require_available(m.exercise_ids);
 e_id:=m.exercise_ids[s.step_index+1];
 if e_id is null then raise exception 'mission target unavailable' using errcode='55000'; end if;
 select * into mapping from private.exercise_vocabulary_mappings where exercise_id=e_id for share;
 if not found then return jsonb_build_object('kind','exercise','exerciseVersionId',e_id); end if;
 perform 1 from private.vocabulary_entries where id=mapping.entry_id and version=mapping.entry_version and review_status='approved' for share;
 if not found then raise exception 'mapped vocabulary unavailable' using errcode='55000'; end if;
 return jsonb_build_object('kind','vocabulary','entryId',mapping.entry_id,'version',mapping.entry_version);
end $$;
revoke all on function private.shared_mission_recall_target(uuid,uuid,uuid) from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.shared_mission_recall_target(uuid,uuid,uuid) to smart_english_learning_gateway;

-- Transitional projection, not a second award. The existing immutable
-- mission_rewards event remains the source. The existing learning_commit
-- updates the session before inserting its reward. This trigger runs inside
-- that very transaction; a conflict rolls back attempt/evidence/completion too.
-- No arbitrary learner, amount, or timestamp inputs. No automatic backfill.
create function private.project_mission_reward() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform private.reconcile_mission_reward(new.session_id);
 return new;
end $$;
revoke all on function private.project_mission_reward() from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
create trigger shared_project_mission_reward after insert on private.mission_rewards
for each row execute function private.project_mission_reward();


-- Source: shared_engine_recall_store.sql
-- Additive draft. Reuse existing recall_cards, immutable event receipts and FSRS service.
-- Only a trusted operator can provision cards. No production cutover or history conversion.
alter table private.recall_cards alter column exercise_id drop not null,
 add column vocabulary_entry_id uuid,
 add column vocabulary_entry_version integer,
 add constraint recall_vocabulary_version_fk foreign key(vocabulary_entry_id,vocabulary_entry_version)
 references private.vocabulary_entries(id,version),
 add constraint recall_exactly_one_target check(
 (exercise_id is not null and vocabulary_entry_id is null and vocabulary_entry_version is null)
 or (exercise_id is null and vocabulary_entry_id is not null and vocabulary_entry_version is not null and vocabulary_entry_version>0));
create unique index recall_vocab_learner_target_unique on private.recall_cards(learner_id,vocabulary_entry_id,vocabulary_entry_version)
 where vocabulary_entry_id is not null;
-- Protect target identity from changing beneath existing review receipts.
create function private.shared_recall_identity_guard() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if (new.id,new.learner_id,new.exercise_id,new.vocabulary_entry_id,new.vocabulary_entry_version,new.scheduler)
 is distinct from (old.id,old.learner_id,old.exercise_id,old.vocabulary_entry_id,old.vocabulary_entry_version,old.scheduler)
 then raise exception 'recall target immutable' using errcode='55000'; end if;
 return new;
end $$;
revoke all on function private.shared_recall_identity_guard() from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
create trigger shared_recall_identity_guard before update on private.recall_cards
for each row execute function private.shared_recall_identity_guard();

-- Called only inside the existing private session-bound definer functions.
-- A mapped old exercise card or a Garden legacy history is not silently
-- converted or merged. HOLD fresh reviews until a reviewed migration exists.
create function private.shared_recall_require_target(p_card uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
declare c private.recall_cards%rowtype;
begin
 select * into strict c from private.recall_cards where id=p_card;
 if c.exercise_id is not null then
  perform private.learning_require_available(array[c.exercise_id]);
  if exists(select 1 from private.exercise_vocabulary_mappings where exercise_id=c.exercise_id)
  then raise exception 'mapped exercise recall requires migration' using errcode='55000'; end if;
 else
  -- Coordinate with the existing Garden per-user transaction lock.
  perform pg_advisory_xact_lock(hashtextextended(c.learner_id::text,9341));
  perform 1 from private.vocabulary_entries where id=c.vocabulary_entry_id and version=c.vocabulary_entry_version and review_status='approved' for share;
  if not found then raise exception 'vocabulary target unavailable' using errcode='55000'; end if;
  if exists(select 1 from private.fsrs_cards where user_id=c.learner_id and word_id=c.vocabulary_entry_id)
   or exists(select 1 from private.fsrs_review_logs where user_id=c.learner_id and word_id=c.vocabulary_entry_id)
   or exists(select 1 from private.recall_cards old_card join private.exercise_vocabulary_mappings m on m.exercise_id=old_card.exercise_id
    where old_card.learner_id=c.learner_id and m.entry_id=c.vocabulary_entry_id and m.entry_version=c.vocabulary_entry_version)
  then raise exception 'legacy recall history requires migration' using errcode='55000'; end if;
 end if;
end $$;
revoke all on function private.shared_recall_require_target(uuid) from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;

-- Exact existing receipt/revision validation retained (including lapses guard).
create or replace function private.recall_read(p_actor uuid,p_session uuid,p_card uuid,p_review uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare c private.recall_cards%rowtype; r jsonb;
begin
 perform private.learning_assert_actor(p_actor,p_session);
 if p_card is null or p_review is null then raise exception 'invalid review' using errcode='22023'; end if;
 select * into c from private.recall_cards where id=p_card and learner_id=p_actor;
 if not found then raise exception 'card ownership required' using errcode='42501'; end if;
 select receipt into r from private.recall_review_events where learner_id=p_actor and card_id=p_card and review_id=p_review;
 if r is null then perform private.shared_recall_require_target(c.id); end if;
 return jsonb_build_object('card',jsonb_build_object('learnerId',c.learner_id,'cardId',c.id,'revision',c.revision,'scheduler',c.scheduler,'data',c.data),'receipt',r);
end $$;

create or replace function private.recall_commit(p_actor uuid,p_session uuid,p_expected integer,p_card jsonb,p_receipt jsonb)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare c private.recall_cards%rowtype; v_card_id uuid; v_review_id uuid; d jsonb; old_receipt jsonb;
begin
 perform private.learning_assert_actor(p_actor,p_session);
 if p_expected is null or p_expected < 0 or jsonb_typeof(p_card) is distinct from 'object'
    or jsonb_typeof(p_receipt) is distinct from 'object' or pg_column_size(p_card)>8192 or pg_column_size(p_receipt)>4096
 then raise exception 'invalid recall write' using errcode='22023'; end if;
 v_card_id:=(p_card->>'cardId')::uuid; v_review_id:=(p_receipt->>'reviewId')::uuid; d:=p_card->'data';
 if v_card_id is null or v_review_id is null or jsonb_typeof(d) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_card))<>5
    or not (p_card ?& array['learnerId','cardId','revision','scheduler','data'])
    or (select count(*) from jsonb_object_keys(d))<>10
    or not (d ?& array['dueAt','lastReviewAt','stability','difficulty','elapsedDays','scheduledDays','reps','lapses','learningSteps','state'])
    or not coalesce((d->>'stability')::numeric > 0 and (d->>'difficulty')::numeric between 1 and 10,false)
    or not coalesce((d->>'elapsedDays')::integer >= 0 and (d->>'scheduledDays')::integer >= 0 and (d->>'learningSteps')::integer >= 0 and (d->>'state')::integer between 1 and 3,false)
    or (select count(*) from jsonb_object_keys(p_receipt))<>9
    or not (p_receipt ?& array['learnerId','cardId','reviewId','expectedRevision','revision','rating','reviewedAt','dueAt','scheduler'])
    or (p_card->>'learnerId')::uuid is distinct from p_actor
    or (p_receipt->>'learnerId')::uuid is distinct from p_actor
    or (p_receipt->>'cardId')::uuid is distinct from v_card_id
    or (p_card->>'revision')::integer is distinct from p_expected+1
    or (p_receipt->>'expectedRevision')::integer is distinct from p_expected
    or (p_receipt->>'revision')::integer is distinct from p_expected+1
    or p_card->>'scheduler' is distinct from 'ts-fsrs@5.4.2/FSRS-6'
    or p_receipt->>'scheduler' is distinct from 'ts-fsrs@5.4.2/FSRS-6'
    or not coalesce((p_receipt->>'rating')::integer between 1 and 4,false)
    or p_receipt->>'reviewedAt' is distinct from d->>'lastReviewAt'
    or p_receipt->>'dueAt' is distinct from d->>'dueAt'
    or d->>'dueAt' is null or d->>'lastReviewAt' is null
    or (d->>'dueAt')::timestamptz <= (d->>'lastReviewAt')::timestamptz
 then raise exception 'invalid recall write' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,9341));
 select * into c from private.recall_cards where id=v_card_id and learner_id=p_actor for update;
 if not found then raise exception 'card ownership required' using errcode='42501'; end if;
 select receipt into old_receipt from private.recall_review_events where learner_id=p_actor and recall_review_events.card_id=v_card_id and recall_review_events.review_id=v_review_id;
 if old_receipt is not null or c.revision <> p_expected then return false; end if;
 perform private.shared_recall_require_target(c.id);
 if (d->>'reps')::integer is distinct from (c.data->>'reps')::integer+1
    or jsonb_typeof(d->'lapses') is distinct from 'number'
    or not coalesce((d->>'lapses')::integer between (c.data->>'lapses')::integer and (c.data->>'lapses')::integer+1,false)
    or (c.data->>'lastReviewAt' is not null and (d->>'lastReviewAt')::timestamptz <= (c.data->>'lastReviewAt')::timestamptz)
 then raise exception 'invalid card transition' using errcode='22023'; end if;
 insert into private.recall_review_events(learner_id,card_id,review_id,expected_revision,receipt)
 values(p_actor,v_card_id,v_review_id,p_expected,p_receipt);
 update private.recall_cards set revision=p_expected+1,data=d where id=v_card_id;
 return true;
end $$;
revoke all on function private.recall_read(uuid,uuid,uuid,uuid),private.recall_commit(uuid,uuid,integer,jsonb,jsonb) from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.recall_read(uuid,uuid,uuid,uuid),private.recall_commit(uuid,uuid,integer,jsonb,jsonb) to smart_english_learning_gateway;


-- Source: shared_engine_mission_adapter.sql
-- Draft only: source-bound Mission recall adapter, no live route switch.
-- Source binding is metadata for existing events, not another recall store.
create table private.mission_recall_sources(
 attempt_id uuid primary key references private.exercise_attempts(id),
 card_id uuid not null references private.recall_cards(id),
 expected_revision integer not null check(expected_revision>=0),
 rating integer not null check(rating in (1,3))
);
alter table private.mission_recall_sources enable row level security;
revoke all on private.mission_recall_sources from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
create trigger mission_recall_source_immutable before update or delete on private.mission_recall_sources
for each row execute function private.studio_immutable();
-- Enforce an actual matching immutable FSRS receipt before transaction commit.
create function private.require_mission_recall_receipt() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from private.recall_review_events r
 join private.exercise_attempts a on a.id=new.attempt_id
 join private.mission_sessions s on s.id=a.session_id
 where r.card_id=new.card_id and r.review_id=new.attempt_id and r.learner_id=s.user_id
 and r.expected_revision=new.expected_revision and (r.receipt->>'rating')::integer=new.rating)
 then raise exception 'mission recall receipt required' using errcode='55000'; end if;
 return new;
end $$;
revoke all on function private.require_mission_recall_receipt() from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
-- Trigger is deliberately invoked as the table owner via a narrow private
-- definer trigger function; deferred execution may be at the restricted login.
alter function private.require_mission_recall_receipt() security definer;
create constraint trigger shared_mission_recall_required after insert on private.mission_recall_sources
deferrable initially deferred for each row execute function private.require_mission_recall_receipt();

-- A fresh source is registered only alongside a fresh authoritative attempt.
-- A historical attempt without source binding must HOLD, never invent a review.
create function private.shared_mission_commit_with_recall(p_actor uuid,p_auth_session uuid,p_session uuid,p_expected integer,p_key uuid,p_response text,p_exercise uuid,p_correct boolean,p_model text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s private.mission_sessions%rowtype; a private.exercise_attempts%rowtype;
 c private.recall_cards%rowtype; mapping private.exercise_vocabulary_mappings%rowtype;
 prep jsonb; result jsonb;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,9341));
 select * into s from private.mission_sessions where id=p_session and user_id=p_actor for update;
 if not found then raise exception 'session ownership required' using errcode='42501'; end if;
 prep:=private.learning_prepare(p_actor,p_auth_session,p_session,p_expected,p_key,p_response);
 result:=private.learning_commit(p_actor,p_auth_session,p_session,p_expected,p_key,p_response,p_exercise,p_correct,p_model);
 select * into strict a from private.exercise_attempts where id=(result->>'attemptId')::uuid and session_id=s.id;
 if prep->>'kind'='receipt' then
  if not exists(select 1 from private.mission_recall_sources where attempt_id=a.id)
  then raise exception 'historical attempt requires migration' using errcode='55000'; end if;
  return result;
 end if;
 -- Pilot supports only reviewed vocabulary mappings. Unmapped Mission
 -- exercises retain their existing path until the complete adapter is ready.
 select * into mapping from private.exercise_vocabulary_mappings where exercise_id=a.exercise_id for share;
 if not found then raise exception 'reviewed vocabulary mapping required' using errcode='55000'; end if;
 select * into c from private.recall_cards where learner_id=p_actor and vocabulary_entry_id=mapping.entry_id
 and vocabulary_entry_version=mapping.entry_version for update;
 if not found then raise exception 'provisioned recall card required' using errcode='55000'; end if;
 perform private.shared_recall_require_target(c.id);
 insert into private.mission_recall_sources(attempt_id,card_id,expected_revision,rating)
 values(a.id,c.id,c.revision,case when a.correct then 3 else 1 end);
 return result;
end $$;
revoke all on function private.shared_mission_commit_with_recall(uuid,uuid,uuid,integer,uuid,text,uuid,boolean,text)
from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.shared_mission_commit_with_recall(uuid,uuid,uuid,integer,uuid,text,uuid,boolean,text) to smart_english_learning_gateway;

-- Return only an owned, immutable, server-derived request. No arbitrary
-- rating, card or review ID accepted. Replay uses original expected revision.
create function private.shared_mission_recall_request(p_actor uuid,p_auth_session uuid,p_attempt uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare b private.mission_recall_sources%rowtype;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 perform 1 from private.exercise_attempts a join private.mission_sessions s on s.id=a.session_id
 where a.id=p_attempt and s.user_id=p_actor for share of s;
 if not found then raise exception 'attempt ownership required' using errcode='42501'; end if;
 select * into b from private.mission_recall_sources where attempt_id=p_attempt;
 if not found then raise exception 'historical attempt requires migration' using errcode='55000'; end if;
 return jsonb_build_object('cardId',b.card_id,'reviewId',b.attempt_id,'expectedRevision',b.expected_revision,'rating',b.rating);
end $$;
revoke all on function private.shared_mission_recall_request(uuid,uuid,uuid)
from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.shared_mission_recall_request(uuid,uuid,uuid) to smart_english_learning_gateway;


-- Source: shared_engine_garden_adapter.sql
-- Draft, local rehearsal only. Operator-provisioned shared sessions; no live start switch.
alter table private.vocabulary_sessions add column shared_recall boolean not null default false;
alter table private.vocabulary_session_items add column shared_entry_version integer,
 add column shared_expected_revision integer,
 add constraint shared_garden_item_pin check ((shared_entry_version is null and shared_expected_revision is null)
 or (shared_entry_version is not null and shared_entry_version>0 and shared_expected_revision is not null and shared_expected_revision>=0)),
 add constraint shared_garden_entry_version_fk foreign key(word_id,shared_entry_version) references private.vocabulary_entries(id,version);
create table private.garden_recall_sources(
 day_id uuid not null,
 position smallint not null,
 review_id uuid not null unique default gen_random_uuid(),
 card_id uuid not null references private.recall_cards(id),
 expected_revision integer not null check(expected_revision>=0),
 rating integer not null check(rating in (1,3)),
 primary key(day_id,position),
 foreign key(day_id,position) references private.vocabulary_session_items(day_id,position)
);
alter table private.garden_recall_sources enable row level security;
revoke all on private.garden_recall_sources from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
create trigger garden_recall_source_immutable before update or delete on private.garden_recall_sources
for each row execute function private.studio_immutable();
create function private.require_garden_recall_receipt() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not exists(select 1 from private.recall_review_events r
 join private.vocabulary_sessions s on s.id=new.day_id
 join private.vocabulary_session_items i on i.day_id=s.id and i.position=new.position
 where r.card_id=new.card_id and r.review_id=new.review_id and r.learner_id=s.user_id
 and r.expected_revision=new.expected_revision and (r.receipt->>'rating')::integer=new.rating
 and i.chosen is not null and new.rating=case when i.chosen=i.correct_choice then 3 else 1 end)
 then raise exception 'garden recall receipt required' using errcode='55000'; end if;
 return new;
end $$;
revoke all on function private.require_garden_recall_receipt() from public,anon,authenticated,service_role,smart_english_learning_gateway,smart_english_studio_gateway;
create constraint trigger shared_garden_recall_required after insert on private.garden_recall_sources
deferrable initially deferred for each row execute function private.require_garden_recall_receipt();

-- Existing daily RPC keeps its exact behavior for legacy sessions, but
-- cannot schedule a review on a session assigned to the shared adapter.
create or replace function garden_api.answer(p_day_id uuid,p_position integer,p_choice integer) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();s private.vocabulary_sessions%rowtype;
 i private.vocabulary_session_items%rowtype; success boolean;
begin
 if p_position is null or p_position not between 1 and 5 or p_choice is null or p_choice not between 1 and 4 then
  raise exception 'invalid garden answer' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,9341));
 select * into s from private.vocabulary_sessions where id=p_day_id and user_id=u and local_day=d for update;
 if not found then raise exception 'garden session not owned or expired' using errcode='42501';end if;
 if s.shared_recall then raise exception 'shared garden adapter required' using errcode='55000';end if;
 select * into i from private.vocabulary_session_items where day_id=s.id and position=p_position for update;
 if not found then raise exception 'unknown garden item' using errcode='22023';end if;
 success:=p_choice=i.correct_choice;
 if i.chosen is not null then
  if i.chosen<>p_choice then raise exception 'answer already recorded' using errcode='22023';end if;
 else
  if p_position<>(select min(position) from private.vocabulary_session_items where day_id=s.id and chosen is null) then raise exception 'answer in sequence' using errcode='22023';end if;
  update private.vocabulary_session_items set chosen=p_choice,answered_at=now() where day_id=s.id and position=p_position;
  perform private.fsrs_record_review(u,i.word_id,s.id,i.position,d,case when success then 3 else 1 end);
  if not exists(select 1 from private.vocabulary_session_items where day_id=s.id and chosen is null) then
   update private.vocabulary_sessions set completed_at=now() where id=s.id and completed_at is null;
   if found then
    perform private.reward_grant(u,'vocabulary_daily',s.id::text,'garden_growth',1);
   end if;
  end if;
 end if;
 return garden_api.snapshot(u,d)||jsonb_build_object('feedback',jsonb_build_object('correct',success,'meaning',i.choices[i.correct_choice],'example',i.example_en));
end $$;

create function private.shared_garden_answer(p_actor uuid,p_auth_session uuid,p_day_id uuid,p_position integer,p_choice integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare d date:=garden_api.local_day();s private.vocabulary_sessions%rowtype;
 i private.vocabulary_session_items%rowtype;w private.vocabulary_entries%rowtype;
 c private.recall_cards%rowtype;b private.garden_recall_sources%rowtype;success boolean;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 if p_position is null or p_position not between 1 and 5 or p_choice is null or p_choice not between 1 and 4
 then raise exception 'invalid garden answer' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,9341));
 select * into s from private.vocabulary_sessions where id=p_day_id and user_id=p_actor and local_day=d for update;
 if not found then raise exception 'garden session not owned or expired' using errcode='42501'; end if;
 if not s.shared_recall then raise exception 'shared garden session required' using errcode='55000'; end if;
 select * into i from private.vocabulary_session_items where day_id=s.id and position=p_position for update;
 if not found then raise exception 'unknown garden item' using errcode='22023'; end if;
 success:=p_choice=i.correct_choice;
 if i.chosen is not null then
  if i.chosen<>p_choice then raise exception 'answer already recorded' using errcode='22023'; end if;
  select * into b from private.garden_recall_sources where day_id=s.id and position=i.position;
  if not found then raise exception 'historical answer requires migration' using errcode='55000'; end if;
 else
  if p_position<>(select min(position) from private.vocabulary_session_items where day_id=s.id and chosen is null)
  then raise exception 'answer in sequence' using errcode='22023'; end if;
  select * into w from private.vocabulary_entries where id=i.word_id and review_status='approved' for share;
  if not found or w.version is distinct from i.shared_entry_version or w.headword is distinct from i.prompt or w.meaning_vi is distinct from i.choices[i.correct_choice]
    or w.example_en is distinct from i.example_en then raise exception 'reviewed garden snapshot unavailable' using errcode='55000'; end if;
  select * into c from private.recall_cards where learner_id=p_actor and vocabulary_entry_id=w.id and vocabulary_entry_version=w.version for update;
  if not found then raise exception 'provisioned recall card required' using errcode='55000'; end if;
  if c.revision is distinct from i.shared_expected_revision then raise exception 'garden recall changed; restart required' using errcode='55000'; end if;
  perform private.shared_recall_require_target(c.id);
  insert into private.garden_recall_sources(day_id,position,card_id,expected_revision,rating)
  values(s.id,i.position,c.id,c.revision,case when success then 3 else 1 end) returning * into b;
  update private.vocabulary_session_items set chosen=p_choice,answered_at=now() where day_id=s.id and position=i.position;
  if not exists(select 1 from private.vocabulary_session_items where day_id=s.id and chosen is null) then
   update private.vocabulary_sessions set completed_at=now() where id=s.id and completed_at is null;
   if found then perform private.reward_grant(p_actor,'vocabulary_daily',s.id::text,'garden_growth',1);end if;
  end if;
 end if;
 return jsonb_build_object('state',garden_api.snapshot(p_actor,d)||jsonb_build_object('feedback',jsonb_build_object('correct',success,'meaning',i.choices[i.correct_choice],'example',i.example_en)),
 'recallRequest',jsonb_build_object('cardId',b.card_id,'reviewId',b.review_id,'expectedRevision',b.expected_revision,'rating',b.rating));
end $$;
revoke all on function private.shared_garden_answer(uuid,uuid,uuid,integer,integer) from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.shared_garden_answer(uuid,uuid,uuid,integer,integer) to smart_english_learning_gateway;


-- Source: shared_engine_daily_picker.sql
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

-- Do not silently project existing Mission flow before release approval.
alter table private.mission_rewards disable trigger shared_project_mission_reward;
commit;
