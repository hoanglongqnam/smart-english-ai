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
