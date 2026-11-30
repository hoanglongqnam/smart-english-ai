begin;

-- Private recall state is provisioned only by a trusted operator. No direct client grants.
create table private.recall_cards (
 id uuid primary key default gen_random_uuid(),
 learner_id uuid not null references auth.users(id),
 exercise_id uuid not null references private.exercise_versions(id),
 revision integer not null default 0 check (revision >= 0),
 scheduler text not null check (scheduler = 'ts-fsrs@5.4.2/FSRS-6'),
 data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 4096),
 unique (learner_id, exercise_id)
);
create table private.recall_review_events (
 learner_id uuid not null references auth.users(id),
 card_id uuid not null references private.recall_cards(id),
 review_id uuid not null,
 expected_revision integer not null check (expected_revision >= 0),
 receipt jsonb not null check (jsonb_typeof(receipt) = 'object' and pg_column_size(receipt) < 4096),
 primary key (learner_id, card_id, review_id),
 unique (card_id, expected_revision)
);
alter table private.recall_cards enable row level security;
alter table private.recall_review_events enable row level security;
revoke all on private.recall_cards, private.recall_review_events from public, anon, authenticated, service_role;
create trigger recall_review_immutable before update or delete on private.recall_review_events
 for each row execute function private.studio_immutable();

-- Both functions validate the live user, session, role, ownership and content state.
-- A receipt may be retrieved after withdrawal without returning exercise content.
create function private.recall_read(p_actor uuid,p_session uuid,p_card uuid,p_review uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare c private.recall_cards%rowtype; r jsonb;
begin
 perform private.learning_assert_actor(p_actor,p_session);
 if p_card is null or p_review is null then raise exception 'invalid review' using errcode='22023'; end if;
 select * into c from private.recall_cards where id=p_card and learner_id=p_actor;
 if not found then raise exception 'card ownership required' using errcode='42501'; end if;
 select receipt into r from private.recall_review_events where learner_id=p_actor and card_id=p_card and review_id=p_review;
 if r is null then perform private.learning_require_available(array[c.exercise_id]); end if;
 return jsonb_build_object('card',jsonb_build_object('learnerId',c.learner_id,'cardId',c.id,'revision',c.revision,'scheduler',c.scheduler,'data',c.data),'receipt',r);
end $$;

create function private.recall_commit(p_actor uuid,p_session uuid,p_expected integer,p_card jsonb,p_receipt jsonb)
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
 select * into c from private.recall_cards where id=v_card_id and learner_id=p_actor for update;
 if not found then raise exception 'card ownership required' using errcode='42501'; end if;
 select receipt into old_receipt from private.recall_review_events where learner_id=p_actor and recall_review_events.card_id=v_card_id and recall_review_events.review_id=v_review_id;
 if old_receipt is not null or c.revision <> p_expected then return false; end if;
 perform private.learning_require_available(array[c.exercise_id]);
 if (d->>'reps')::integer is distinct from (c.data->>'reps')::integer+1
    or (d->>'lapses')::integer not between (c.data->>'lapses')::integer and (c.data->>'lapses')::integer+1
    or (c.data->>'lastReviewAt' is not null and (d->>'lastReviewAt')::timestamptz <= (c.data->>'lastReviewAt')::timestamptz)
 then raise exception 'invalid card transition' using errcode='22023'; end if;
 insert into private.recall_review_events(learner_id,card_id,review_id,expected_revision,receipt)
 values(p_actor,v_card_id,v_review_id,p_expected,p_receipt);
 update private.recall_cards set revision=p_expected+1,data=d where id=v_card_id;
 return true;
end $$;
revoke all on function private.recall_read(uuid,uuid,uuid,uuid),private.recall_commit(uuid,uuid,integer,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.recall_read(uuid,uuid,uuid,uuid),private.recall_commit(uuid,uuid,integer,jsonb,jsonb) to smart_english_learning_gateway;
commit;
