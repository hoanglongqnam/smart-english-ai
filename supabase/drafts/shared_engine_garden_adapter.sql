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
