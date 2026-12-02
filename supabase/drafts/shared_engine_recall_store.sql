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
