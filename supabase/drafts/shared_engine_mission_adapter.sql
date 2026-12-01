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
