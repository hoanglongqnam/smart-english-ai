// Independent repeatable-read reconciliation of the committed Reading browser fixture.
// Retired content remains historical evidence; do not republish, backfill or repair it.
import assert from 'node:assert/strict';
import {summarizeReadingEvidence} from '../src/modules/studios/reading-contract.mjs';
export async function readingStudioAcceptance(admin,{dbUrl,learner,objective,publicationId,previewId,activities,contextWord,withdrawn=false}){
 assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));assert.ok(!process.env.VERCEL);
 assert.equal(activities.length,5);assert.equal(new Set(activities.map(x=>x.exerciseId)).size,5);
 assert.equal(new Set(activities.map(x=>x.missionId)).size,5);
 const expected=new Map(activities.map(x=>[x.exerciseId,x]));
 await admin.begin(async sql=>{
  await sql.unsafe('set transaction isolation level repeatable read, read only');
  const [mode]=await sql`select current_setting('transaction_read_only') as ro,
   (select tgenabled='D' from pg_trigger where tgrelid='private.mission_rewards'::regclass and tgname='shared_project_mission_reward') as projection_disabled,
   exists(select 1 from public.content_active_publications where revision_id=${publicationId}) as active`;
  assert.deepEqual(mode,{ro:'on',projection_disabled:true,active:!withdrawn});
  const rows=await sql`select s.id as session_id,s.mission_id,s.revision,s.step_index,s.completed_at is not null as completed,
   a.id as attempt_id,a.exercise_id,a.expected_revision,a.resulting_revision,a.resulting_step_index,a.completed as attempt_completed,
   a.correct,a.scoring_model,a.response,e.objective_id,e.support,e.correct as evidence_correct,
   x.publication_id,r.dimension,r.version as rubric_version,r.recall_intent,
   m.exercise_ids,rew.points,
   b.card_id,b.expected_revision as card_revision,b.rating
   from private.mission_sessions s join private.mission_versions m on m.id=s.mission_id
   left join private.exercise_attempts a on a.session_id=s.id
   left join private.assessment_evidence e on e.attempt_id=a.id
   left join private.exercise_versions x on x.id=a.exercise_id
   left join private.reading_rubrics r on r.exercise_id=x.id
   left join private.mission_rewards rew on rew.session_id=s.id
   left join private.mission_recall_sources b on b.attempt_id=a.id
   where s.user_id=${learner.id}`;
  assert.equal(rows.length,5);assert.equal(new Set(rows.map(x=>x.session_id)).size,5);assert.equal(new Set(rows.map(x=>x.attempt_id)).size,5);
  const observed=new Set();
  const responses={literal:'option-a',cloze:'["item-1","item-1"]','open-cloze':'["straight","left"]',gapped:'["item-1","item-2"]',context:'item-1'};
  for(const row of rows){
   const v=expected.get(row.exercise_id);assert.ok(v);assert.ok(!observed.has(v.key));observed.add(v.key);
   assert.equal(row.mission_id,v.missionId);assert.deepEqual(row.exercise_ids,[v.exerciseId]);
   assert.equal(row.publication_id,publicationId);assert.equal(row.objective_id,objective);
   assert.equal(row.revision,1);assert.equal(row.step_index,1);assert.equal(row.completed,true);
   assert.equal(row.expected_revision,0);assert.equal(row.resulting_revision,1);assert.equal(row.resulting_step_index,1);
   assert.equal(row.attempt_completed,true);assert.equal(row.correct,true);assert.equal(row.evidence_correct,true);
   assert.equal(row.support,'independent');assert.equal(row.scoring_model,'deterministic-v1');
   assert.equal(row.response,responses[v.key]);assert.equal(row.points,1);
   assert.equal(row.rubric_version,'reading-rubric-v1');
   assert.equal(row.dimension,v.key==='context'?'vocabulary_context':'literal');
   assert.equal(row.recall_intent,v.key==='context'?'single-vocabulary':'none');
   if(v.key==='context'){assert.ok(row.card_id);assert.equal(row.card_revision,0);assert.equal(row.rating,3);}
   else{assert.equal(row.card_id,null);assert.equal(row.card_revision,null);assert.equal(row.rating,null);}
  }
  assert.deepEqual([...observed].sort(),['cloze','context','gapped','literal','open-cloze']);
  const contextual=rows.find(x=>x.recall_intent==='single-vocabulary');
  const cards=await sql`select id,learner_id,vocabulary_entry_id,vocabulary_entry_version,exercise_id,revision,scheduler,data
   from private.recall_cards where learner_id=${learner.id}`;
  assert.equal(cards.length,1);const c=cards[0];
  assert.equal(c.id,contextual.card_id);assert.equal(c.vocabulary_entry_id,contextWord);assert.equal(c.vocabulary_entry_version,1);
  assert.equal(c.exercise_id,null);assert.equal(c.revision,1);assert.equal(c.data.reps,1);
  const events=await sql`select card_id,learner_id,review_id,expected_revision,receipt
   from private.recall_review_events where learner_id=${learner.id} or card_id=${c.id}`;
  assert.equal(events.length,1);const event=events[0],receipt=event.receipt;
  assert.equal(event.learner_id,learner.id);assert.equal(event.card_id,c.id);assert.equal(event.review_id,contextual.attempt_id);assert.equal(event.expected_revision,0);
  assert.equal(receipt.learnerId,learner.id);assert.equal(receipt.cardId,c.id);assert.equal(receipt.reviewId,contextual.attempt_id);
  assert.equal(receipt.expectedRevision,0);assert.equal(receipt.revision,1);assert.equal(receipt.rating,3);assert.equal(receipt.scheduler,c.scheduler);
  assert.equal(receipt.reviewedAt,c.data.lastReviewAt);assert.equal(receipt.dueAt,c.data.dueAt);
  const [counts]=await sql`select
   (select count(*)::int from private.exercise_vocabulary_mappings where exercise_id=${contextual.exercise_id} and entry_id=${contextWord} and entry_version=1) as mappings,
   (select count(*)::int from private.vocabulary_entries where id=${contextWord} and review_status='retired') as retired_word,
   (select count(*)::int from private.exercise_retirements where exercise_id in (${activities[0].exerciseId},${previewId})) as retired_exercises,
   (select count(*)::int from private.exercise_attempts where exercise_id=${previewId}) as preview_attempts,
   (select count(*)::int from private.recall_cards where exercise_id=${previewId}) as preview_cards,
   (select count(*)::int from private.fsrs_cards where user_id=${learner.id}) as legacy_cards,
   (select count(*)::int from private.fsrs_review_logs where user_id=${learner.id}) as legacy_reviews,
   (select count(*)::int from private.reward_ledger where user_id=${learner.id} and reward_kind='mission_point') as projected_points,
   (select count(*)::int from private.vocabulary_sessions where user_id=${learner.id}) as garden_sessions`;
  assert.deepEqual(counts,{mappings:1,retired_word:1,retired_exercises:2,preview_attempts:0,preview_cards:0,legacy_cards:0,legacy_reviews:0,projected_points:0,garden_sessions:0});
  const summary=summarizeReadingEvidence(rows.map(r=>({attemptId:r.attempt_id,learnerId:learner.id,objectiveId:r.objective_id,exerciseVersionId:r.exercise_id,support:r.support,correct:r.evidence_correct})),{
   learnerId:learner.id,objectiveId:objective,activities:rows.map(r=>({objectiveId:r.objective_id,exerciseVersionId:r.exercise_id,rubric:{version:r.rubric_version,dimension:r.dimension}}))
  });
  assert.equal(summary.overall.uniqueAttempts,5);
  assert.equal(summary.overall.counts.independentCorrect,5);
  assert.equal(summary.dimensions.literal.uniqueAttempts,4);assert.equal(summary.dimensions.vocabulary_context.uniqueAttempts,1);
  assert.equal(summary.dimensions.inference.uniqueAttempts,0);
  assert.equal(summary.mastery,'unknown');assert.equal(summary.transfer,'unknown');assert.equal(summary.cefrEstimate,null);
  console.log('Reading Studio 07A6B committed reconciliation PASS: '+JSON.stringify({withdrawn,attempts:rows.length,evidence:summary.overall.uniqueAttempts,sourceRewards:rows.length,canonicalCards:cards.length,recallEvents:events.length,...counts,mastery:summary.mastery}));
 });
}
