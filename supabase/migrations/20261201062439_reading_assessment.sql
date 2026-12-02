-- Rollback-only candidate. Reuse the existing owned Mission attempt and evidence.
-- Single-exercise Reading pilot; no new public RPC or assessment store.
create function private.reading_assessment_guard(p_actor uuid,p_auth_session uuid,p_session uuid,p_exercise uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s private.mission_sessions%rowtype; m private.mission_versions%rowtype;
begin
 perform private.learning_assert_actor(p_actor,p_auth_session);
 if p_exercise is null or p_session is null then raise exception 'reading binding required' using errcode='22023';end if;
 -- Match the shared recall adapter's learner-before-session lock ordering.
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,9341));
 select * into s from private.mission_sessions where id=p_session and user_id=p_actor for update;
 if not found then raise exception 'session ownership required' using errcode='42501';end if;
 select * into strict m from private.mission_versions where id=s.mission_id;
 if m.exercise_ids is distinct from array[p_exercise] then
  raise exception 'reading session binding mismatch' using errcode='55000';
 end if;
 -- Existing mapping and rubric insert validators lock the exercise FOR SHARE.
 -- Exclusive lock serializes those edits and retirement with the pilot commit.
 -- Kept deliberately bounded to one exercise; production contention review pending.
 perform 1 from private.exercise_versions where id=p_exercise for update;
 if not found then raise exception 'reading exercise unavailable' using errcode='55000';end if;
 return private.reading_catalog_entry(p_actor,p_auth_session,p_exercise);
end $$;
revoke all on function private.reading_assessment_guard(uuid,uuid,uuid,uuid)
from public,anon,authenticated,service_role,smart_english_studio_gateway;
grant execute on function private.reading_assessment_guard(uuid,uuid,uuid,uuid) to smart_english_learning_gateway;
