// Independent read-only reconciliation of committed synthetic app/concurrency fixtures.
// No data repair, migration, historical conversion or hosted query.
import assert from 'node:assert/strict';
export async function sharedEngineAcceptance(admin,{dbUrl,browserLearner,gardenLearner,raceLearner}){
 assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));
 assert.ok(!process.env.VERCEL);
 const ids=[browserLearner.id,gardenLearner.id,raceLearner.id];
 assert.equal(new Set(ids).size,3);
 await admin.begin(async sql=>{
  await sql.unsafe('set transaction isolation level repeatable read, read only');
  const [mode]=await sql`select current_setting('transaction_read_only') as ro,
   (select tgenabled='D' from pg_trigger where tgrelid='private.mission_rewards'::regclass and tgname='shared_project_mission_reward') as projection_disabled`;
  assert.deepEqual(mode,{ro:'on',projection_disabled:true});
  // Match every source to the persisted actor, content version, revision,
  // derived rating, and immutable event. Count missing/extra sources both ways.
  const [inventory]=await sql`with cards as (
    select * from private.recall_cards where learner_id=any(${ids}::uuid[])
   ), events as (
    select r.* from private.recall_review_events r join cards c on c.id=r.card_id
   ), bindings as (
    select s.user_id as learner_id,g.card_id,g.review_id,g.expected_revision,g.rating,
      i.word_id as word_id,i.shared_entry_version as entry_version,
      (s.shared_recall and i.chosen is not null and g.rating=case when i.chosen=i.correct_choice then 3 else 1 end
       and g.expected_revision=i.shared_expected_revision) as valid
    from private.garden_recall_sources g join private.vocabulary_sessions s on s.id=g.day_id
    join private.vocabulary_session_items i on i.day_id=g.day_id and i.position=g.position
    where s.user_id=any(${ids}::uuid[])
    union all
    select s.user_id,m.card_id,m.attempt_id,m.expected_revision,m.rating,v.entry_id,v.entry_version,
      (m.rating=case when a.correct then 3 else 1 end and e.attempt_id is not null and e.correct=a.correct)
    from private.mission_recall_sources m join private.exercise_attempts a on a.id=m.attempt_id
    join private.mission_sessions s on s.id=a.session_id
    join private.exercise_vocabulary_mappings v on v.exercise_id=a.exercise_id
    left join private.assessment_evidence e on e.attempt_id=a.id
    where s.user_id=any(${ids}::uuid[])
   ), card_checks as (
    select c.id,c.revision,count(r.review_id)::int as event_count,min(r.expected_revision) as first_revision,max(r.expected_revision) as last_revision
    from cards c left join events r on r.card_id=c.id group by c.id,c.revision
   )
   select
    (select count(*)::int from cards) as cards,
    (select count(*)::int from events) as events,
    (select count(*)::int from bindings) as bindings,
    (select count(*)::int from bindings b left join cards c on c.id=b.card_id
      left join events r on r.card_id=b.card_id and r.review_id=b.review_id
      where b.valid is distinct from true or c.id is null or r.review_id is null
       or c.learner_id is distinct from b.learner_id or r.learner_id is distinct from b.learner_id
       or c.vocabulary_entry_id is distinct from b.word_id or c.vocabulary_entry_version is distinct from b.entry_version
       or r.expected_revision is distinct from b.expected_revision
       or (r.receipt->>'rating')::int is distinct from b.rating
       or r.receipt->>'reviewId' is distinct from b.review_id::text
       or r.receipt->>'cardId' is distinct from b.card_id::text
       or r.receipt->>'learnerId' is distinct from b.learner_id::text
       or (r.receipt->>'revision')::int is distinct from b.expected_revision+1
       or r.receipt->>'scheduler' is distinct from c.scheduler) as binding_mismatches,
    (select count(*)::int from events r where
      (select count(*) from bindings b where b.card_id=r.card_id and b.review_id=r.review_id)<>1) as unbound_or_duplicate,
    (select count(*)::int from card_checks c where c.revision<>c.event_count
     or (c.event_count>0 and (c.first_revision<>0 or c.last_revision<>c.revision-1))) as broken_revision_streams,
    (select count(*)::int from cards c where c.vocabulary_entry_id is null or c.exercise_id is not null
     or (c.data->>'reps')::int is distinct from c.revision) as wrong_card_state,
    (select count(*)::int from cards c where c.revision>0 and not exists(
     select 1 from events r where r.card_id=c.id and r.expected_revision=c.revision-1
      and r.receipt->>'dueAt'=c.data->>'dueAt' and r.receipt->>'reviewedAt'=c.data->>'lastReviewAt')) as wrong_tail,
    (select count(*)::int from private.fsrs_cards where user_id=any(${ids}::uuid[])) as legacy_cards,
    (select count(*)::int from private.fsrs_review_logs where user_id=any(${ids}::uuid[])) as legacy_events`;
  assert.deepEqual(inventory,{cards:15,events:15,bindings:15,binding_mismatches:0,unbound_or_duplicate:0,broken_revision_streams:0,wrong_card_state:0,wrong_tail:0,legacy_cards:0,legacy_events:0});
  const [rewards]=await sql`select
   (select count(*)::int from private.vocabulary_sessions where user_id=any(${ids}::uuid[]) and shared_recall) as garden_sessions,
   (select count(*)::int from private.vocabulary_sessions where user_id=any(${ids}::uuid[]) and completed_at is not null) as completed_gardens,
   (select count(*)::int from private.vocabulary_session_items i join private.vocabulary_sessions s on s.id=i.day_id where s.user_id=any(${ids}::uuid[]) and i.chosen is not null) as answered,
   (select count(*)::int from private.exercise_attempts a join private.mission_sessions s on s.id=a.session_id where s.user_id=any(${ids}::uuid[])) as mission_attempts,
   (select count(*)::int from private.mission_rewards r join private.mission_sessions s on s.id=r.session_id where s.user_id=any(${ids}::uuid[])) as mission_rewards,
   (select count(*)::int from private.reward_ledger where user_id=any(${ids}::uuid[]) and reward_kind='garden_growth') as growth_events,
   (select coalesce(sum(amount),0)::int from private.reward_ledger where user_id=any(${ids}::uuid[]) and reward_kind='garden_growth') as growth,
   (select count(*)::int from private.reward_ledger where user_id=any(${ids}::uuid[]) and reward_kind='mission_point') as point_events,
   (select coalesce(sum(amount),0)::int from private.reward_ledger where user_id=any(${ids}::uuid[]) and reward_kind='mission_point') as points,
   (select count(*)::int from private.reward_ledger l where l.user_id=any(${ids}::uuid[]) and l.source_kind='vocabulary_daily' and not exists(
    select 1 from private.vocabulary_sessions s where s.id::text=l.source_key and s.user_id=l.user_id and s.completed_at is not null)) as orphan_growth,
   (select count(*)::int from private.reward_ledger l where l.user_id=any(${ids}::uuid[]) and l.source_kind='mission_completion_v1' and not exists(
    select 1 from private.mission_rewards r join private.mission_sessions s on s.id=r.session_id
     where r.session_id::text=l.source_key and s.user_id=l.user_id and s.completed_at is not null and r.points=l.amount and r.created_at=l.earned_at)) as orphan_points`;
  assert.deepEqual(rewards,{garden_sessions:3,completed_gardens:2,answered:10,mission_attempts:5,mission_rewards:2,growth_events:2,growth:2,point_events:2,points:2,orphan_growth:0,orphan_points:0});
  console.log('Shared engine 05D committed reconciliation PASS: '+JSON.stringify({inventory,rewards}));
 });
}
