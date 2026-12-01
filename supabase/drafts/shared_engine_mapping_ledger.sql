-- Candidate DDL only. Apply inside an isolated transaction for review.
-- No hosted migration, automatic publication, backfill or live write switch.
alter table private.vocabulary_entries add constraint vocabulary_entry_id_version_unique unique(id,version);
create table private.exercise_vocabulary_mappings (
 review_id uuid primary key default gen_random_uuid(),
 exercise_id uuid not null unique references private.exercise_versions(id),
 entry_id uuid not null,
 entry_version integer not null check(entry_version>0),
 reviewer_id uuid not null references auth.users(id),
 review_note text not null check(char_length(btrim(review_note)) between 1 and 1000),
 reviewed_at timestamptz not null default now(),
 foreign key(entry_id,entry_version) references private.vocabulary_entries(id,version)
);
alter table private.exercise_vocabulary_mappings enable row level security;
revoke all on private.exercise_vocabulary_mappings from public,anon,authenticated,service_role;
-- Operator-owned reviewed mapping. This is not a learner-facing RPC.
create function private.validate_exercise_vocabulary_mapping() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform private.learning_require_available(array[new.exercise_id]);
 perform 1 from private.user_roles where user_id=new.reviewer_id and role='admin' for share;
 if not found then raise exception 'mapping reviewer required' using errcode='42501'; end if;
 if exists(select 1 from private.exercise_versions where id=new.exercise_id and author_id=new.reviewer_id)
 then raise exception 'independent reviewer required' using errcode='42501'; end if;
 perform 1 from private.vocabulary_entries where id=new.entry_id and version=new.entry_version and review_status='approved' for share;
 if not found then raise exception 'reviewed vocabulary required' using errcode='55000'; end if;
 return new;
end $$;
revoke all on function private.validate_exercise_vocabulary_mapping() from public,anon,authenticated,service_role;
create trigger validate_exercise_vocabulary_mapping before insert on private.exercise_vocabulary_mappings
for each row execute function private.validate_exercise_vocabulary_mapping();
create trigger immutable_exercise_vocabulary_mapping before update or delete on private.exercise_vocabulary_mappings
for each row execute function private.studio_immutable();
-- Protect mapped word/sense/version content. Retirement is allowed; future
-- trusted reads/commits must check both current availability and mapping.
create function private.protect_mapped_vocabulary() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if exists(select 1 from private.exercise_vocabulary_mappings where entry_id=old.id) then
  if (to_jsonb(new)-'review_status') is distinct from (to_jsonb(old)-'review_status')
    or not (new.review_status=old.review_status or (old.review_status='approved' and new.review_status='retired'))
  then raise exception 'mapped vocabulary is immutable' using errcode='55000'; end if;
 end if;
 return new;
end $$;
revoke all on function private.protect_mapped_vocabulary() from public,anon,authenticated,service_role;
create trigger protect_mapped_vocabulary before update on private.vocabulary_entries
for each row execute function private.protect_mapped_vocabulary();

-- Extend existing ledger; preserve all legacy keys and units. Fail closed if
-- baseline constraint names/definitions have drifted. No new ledger table.
alter table private.reward_ledger
 drop constraint reward_ledger_source_kind_check,
 drop constraint reward_ledger_reward_kind_check,
 drop constraint reward_ledger_check,
 add constraint reward_ledger_source_kind_check check(source_kind in ('daily_checkin','vocabulary_daily','mission_completion_v1')),
 add constraint reward_ledger_reward_kind_check check(reward_kind in ('dew','garden_growth','mission_point')),
 add constraint reward_ledger_check check(
 (source_kind='daily_checkin' and reward_kind='dew' and amount in (20,200))
 or (source_kind='vocabulary_daily' and reward_kind='garden_growth' and amount=1)
 or (source_kind='mission_completion_v1' and reward_kind='mission_point' and amount=1 and source_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'));
-- Explicit operator-only reconciliation for one already-completed source.
-- No arbitrary learner/amount inputs, no scheduled backfill or dual-write hook.
create function private.reconcile_mission_reward(p_session uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $$
declare s private.mission_sessions%rowtype; r private.mission_rewards%rowtype;
begin
 select * into s from private.mission_sessions where id=p_session and completed_at is not null for share;
 if not found then raise exception 'completed mission required' using errcode='55000'; end if;
 select * into r from private.mission_rewards where session_id=s.id;
 if not found then raise exception 'mission reward source missing' using errcode='55000'; end if;
 insert into private.reward_ledger(user_id,source_kind,source_key,reward_kind,amount,earned_at)
 values(s.user_id,'mission_completion_v1',s.id::text,'mission_point',r.points,r.created_at)
 on conflict(user_id,source_kind,source_key,reward_kind) do nothing;
 if not exists(select 1 from private.reward_ledger where user_id=s.user_id and source_kind='mission_completion_v1'
 and source_key=s.id::text and reward_kind='mission_point' and amount=r.points and earned_at=r.created_at)
 then raise exception 'mission reward reconciliation conflict' using errcode='55000'; end if;
end $$;
revoke all on function private.reconcile_mission_reward(uuid) from public,anon,authenticated,service_role;
