// Exercise the migrated schema; all synthetic rubric fixtures roll back.
import assert from 'node:assert/strict';
import {createReadingAssessmentAdapter} from '../src/modules/studios/reading-assessment-adapter.mjs';
import {summarizeReadingEvidence} from '../src/modules/studios/reading-contract.mjs';
import {assembleReadingCatalogEntry} from '../src/modules/studios/reading-catalog.mjs';
export async function readingCatalogLab(admin,{dbUrl,learner,peer,author,reviewer,publicationId,source,stamp}){
 assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));assert.ok(!process.env.VERCEL);
 const rollback=new Error('intentional reading catalog rollback');
 const [beforeRole]=await admin`select pg_has_role(session_user,'smart_english_learning_gateway','SET') as can_set`;
 await assert.rejects(admin.begin(async tx=>{
  const [installed]=await tx`select to_regclass('private.reading_rubrics') is not null as rubric,
   to_regprocedure('private.reading_catalog_entry(uuid,uuid,uuid)') is not null as gateway,
   to_regprocedure('private.reading_assessment_guard(uuid,uuid,uuid,uuid)') is not null as assessment,
   (select count(*)::int from private.reading_rubrics) as initial_rubrics`;
  assert.deepEqual(installed,{rubric:true,gateway:true,assessment:true,initial_rubrics:0});
  if(!beforeRole.can_set)await tx.unsafe('grant smart_english_learning_gateway to current_user with set true');
  const asLearning=(fn,scope=tx)=>scope.savepoint(async q=>{
   await q.unsafe('set local role smart_english_learning_gateway');
   const [identity]=await q`select current_user::text as role`;
   assert.equal(identity.role,'smart_english_learning_gateway');
   const value=await fn(q);await q.unsafe('reset role');return value;
  });
  const deny=(fn,code,scope=tx)=>asLearning(q=>assert.rejects(q.savepoint(fn),e=>e.code===code),scope);
  const entry=(q,exerciseId,actor=learner,session=actor.session)=>q`select private.reading_catalog_entry(${actor.id}::uuid,${session}::uuid,${exerciseId}::uuid) as result`.then(r=>r[0].result);
  for(const role of ['anon','authenticated','service_role','smart_english_studio_gateway']){
   const [{allowed,assessment}]=await tx`select has_function_privilege(${role},'private.reading_catalog_entry(uuid,uuid,uuid)','EXECUTE') as allowed,has_function_privilege(${role},'private.reading_assessment_guard(uuid,uuid,uuid,uuid)','EXECUTE') as assessment`;assert.equal(allowed,false);assert.equal(assessment,false);
  }
  const createExercise=async(kind,prompt,choices)=>{
   const envelope={id:'reading-'+kind+'-'+stamp,version:1,type:'single-choice',taskKind:'reading-comprehension',prompt,options:choices.map((label,i)=>({id:'option-'+i,label}))};
   const [{id}]=await tx`insert into private.exercise_versions(code,version,publication_id,author_id,envelope)
    values(${envelope.id},1,${publicationId},${author.id},${JSON.stringify(envelope)}::text::jsonb) returning id`;
   const key={exerciseId:envelope.id,version:1,type:'single-choice',correctOptionId:'option-0'};
   await tx`insert into private.exercise_answer_keys(exercise_id,answer_key) values(${id},${JSON.stringify(key)}::text::jsonb)`;
   await tx`select private.exercise_review(${reviewer.id}::uuid,${reviewer.session}::uuid,${id}::uuid,'approve','Synthetic reading review')`;
   return id;
  };
  const literal=await createExercise('literal','Where should you turn left?',['At the park','At the museum']);
  const vocab=await createExercise('vocab','What does “straight” mean in this direction?',['Without turning','Backwards']);
  const inference=await createExercise('inference','What will you probably do after going straight?',['Turn left at the park','Turn right at the museum']);
  await deny(q=>entry(q,literal),'55000');
  const rubric=(q,e,reviewerId,dimension,intent)=>q`insert into private.reading_rubrics(exercise_id,reviewer_id,dimension,criterion,recall_intent)
    values(${e},${reviewerId},${dimension},'Use the passage meaning; internal rubric only.',${intent})`;
  await assert.rejects(tx.savepoint(q=>rubric(q,literal,author.id,'literal','none')),e=>e.code==='42501');
  await assert.rejects(tx.savepoint(q=>rubric(q,vocab,reviewer.id,'vocabulary_context','single-vocabulary')),e=>e.code==='55000');
  await rubric(tx,literal,reviewer.id,'literal','none');
  await rubric(tx,inference,reviewer.id,'inference','none');
  const [{id:word}]=await tx`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
    values('straight','thẳng','adverb','A1','Go straight.','Synthetic original','approved',${author.id},${reviewer.id},'Synthetic review') returning id`;
  await tx`insert into private.exercise_vocabulary_mappings(exercise_id,entry_id,entry_version,reviewer_id,review_note)
    values(${vocab},${word},1,${reviewer.id},'Synthetic contextual mapping')`;
  await rubric(tx,vocab,reviewer.id,'vocabulary_context','single-vocabulary');
  const l=assembleReadingCatalogEntry(await asLearning(q=>entry(q,literal)));
  const v=assembleReadingCatalogEntry(await asLearning(q=>entry(q,vocab)));
  assert.equal(l.activity.recallTarget,null);assert.equal(l.learnerView.passage,'Go straight. Turn left at the park.');
  assert.deepEqual(v.activity.recallTarget,{kind:'vocabulary',entryId:word,version:1});
  assert.ok(!Object.hasOwn(v.learnerView,'rubric'));assert.ok(!Object.hasOwn(v.learnerView.exercise,'answerKey'));
  await deny(q=>entry(q,literal,learner,peer.session),'42501');
  await deny(q=>q`select * from private.reading_rubrics`,'42501');
  await deny(q=>rubric(q,literal,reviewer.id,'literal','none'),'42501');
  await assert.rejects(tx.savepoint(q=>q`update private.reading_rubrics set criterion='Changed' where exercise_id=${literal}`),e=>e.code==='55000');
  // Three distinct one-step missions reuse existing immutable exercise versions.
  const start=async(exerciseId,name)=>{
   const [{id}]=await tx`insert into private.mission_versions(code,version,title,exercise_ids)
    values(${'reading-assessment-'+name+'-'+stamp},1,${'Synthetic reading '+name},array[${exerciseId}::uuid]) returning id`;
   return asLearning(async q=>(await q`select private.learning_start(${learner.id}::uuid,${learner.session}::uuid,${id}::uuid) as result`)[0].result);
  };
  const literalSession=await start(literal,'literal'),vocabSession=await start(vocab,'vocab'),inferenceSession=await start(inference,'inference');
  const verified=user=>({userId:user.id,sessionId:user.session,isAnonymous:false});
  const run=(exerciseId,input,user=learner)=>asLearning(q=>createReadingAssessmentAdapter({
   transaction:fn=>q.savepoint(fn),verifyActor:async()=>verified(user),clock:()=>new Date().toISOString(),exerciseVersionId:exerciseId
  })(input));
  const request=(sessionId,response)=>({sessionId,expectedRevision:0,idempotencyKey:crypto.randomUUID(),response});
  const literalInput=request(literalSession,'option-0'),vocabInput=request(vocabSession,'option-1'),inferenceInput=request(inferenceSession,'option-0');
  const counts=async sid=>(await tx`select
   (select count(*)::int from private.exercise_attempts where session_id=${sid}) as attempts,
   (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${sid}) as evidence,
   (select count(*)::int from private.mission_recall_sources m join private.exercise_attempts a on a.id=m.attempt_id where a.session_id=${sid}) as bindings,
   (select count(*)::int from private.mission_rewards where session_id=${sid}) as rewards`)[0];
  await assert.rejects(run(vocab,literalInput),e=>e.code==='55000');
  await assert.rejects(run(literal,literalInput,peer),e=>e.code==='42501');
  await assert.rejects(run(literal,{...literalInput,rating:3}),TypeError);
  assert.deepEqual(await counts(literalSession),{attempts:0,evidence:0,bindings:0,rewards:0});
  const correct=await run(literal,literalInput);
  assert.equal(correct.attempt.correct,true);assert.equal(correct.attempt.completed,true);assert.equal(correct.recall,null);
  assert.deepEqual(await run(literal,literalInput),correct);
  await assert.rejects(run(literal,{...literalInput,response:'option-1'}),e=>e.code==='55000');
  await assert.rejects(run(literal,{...literalInput,idempotencyKey:crypto.randomUUID()}),e=>e.code==='55000');
  assert.deepEqual(await counts(literalSession),{attempts:1,evidence:1,bindings:0,rewards:1});
  // A mapped reading exercise MUST have a canonical card; no silent fallback.
  await assert.rejects(run(vocab,vocabInput),e=>e.code==='55000');
  assert.deepEqual(await counts(vocabSession),{attempts:0,evidence:0,bindings:0,rewards:0});
  const initial={dueAt:new Date().toISOString(),lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0};
  const [{id:cardId}]=await tx`insert into private.recall_cards(learner_id,vocabulary_entry_id,vocabulary_entry_version,scheduler,data)
   values(${learner.id},${word},1,'ts-fsrs@5.4.2/FSRS-6',${JSON.stringify(initial)}::text::jsonb) returning id`;
  const incorrect=await run(vocab,vocabInput);
  assert.equal(incorrect.attempt.correct,false);assert.equal(incorrect.attempt.completed,true);
  assert.equal(incorrect.recall.cardId,cardId);assert.equal(incorrect.recall.reviewId,incorrect.attempt.attemptId);
  assert.equal(incorrect.recall.rating,1);assert.equal(incorrect.recall.revision,1);
  assert.deepEqual(await run(vocab,vocabInput),incorrect);
  await tx.unsafe('set constraints all immediate');
  assert.deepEqual(await counts(vocabSession),{attempts:1,evidence:1,bindings:1,rewards:1});
  const [recall]=await tx`select revision,(select count(*)::int from private.recall_review_events where card_id=${cardId}) as reviews
   from private.recall_cards where id=${cardId}`;
  assert.deepEqual(recall,{revision:1,reviews:1});
  const rows=await tx`select a.id as "attemptId",s.user_id as "learnerId",e.objective_id as "objectiveId",
   a.exercise_id as "exerciseVersionId",e.support,e.correct
   from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id
   join private.mission_sessions s on s.id=a.session_id where s.id in (${literalSession},${vocabSession})`;
  const summary=summarizeReadingEvidence(rows,{learnerId:learner.id,objectiveId:l.activity.objectiveId,activities:[l.activity,v.activity]});
  assert.equal(summary.overall.uniqueAttempts,2);
  assert.equal(summary.dimensions.literal.counts.independentCorrect,1);
  assert.equal(summary.dimensions.vocabulary_context.counts.independentIncorrect,1);
  assert.equal(summary.mastery,'unknown');
  // A later mapping must not silently turn a reading-only rubric into recall.
  await tx`insert into private.exercise_vocabulary_mappings(exercise_id,entry_id,entry_version,reviewer_id,review_note)
    values(${literal},${word},1,${reviewer.id},'Synthetic later conflict')`;
  await deny(q=>entry(q,literal),'55000');
  await assert.rejects(run(literal,literalInput),e=>e.code==='55000');
  assert.deepEqual(await counts(literalSession),{attempts:1,evidence:1,bindings:0,rewards:1});
  await tx`update private.vocabulary_entries set review_status='retired' where id=${word}`;
  await deny(q=>entry(q,vocab),'55000');
  await assert.rejects(run(vocab,vocabInput),e=>e.code==='55000');
  assert.deepEqual(await counts(vocabSession),{attempts:1,evidence:1,bindings:1,rewards:1});
  // Independent unmapped reading exercise remains available before withdrawal.
  const independent=assembleReadingCatalogEntry(await asLearning(q=>entry(q,inference)));
  assert.equal(independent.activity.recallTarget,null);
  // Withdrawal must fail on a previously available entry, not on an already retired target.
  await tx`update private.content_sources set rights_status='rejected' where id=${source}`;
  await deny(q=>entry(q,inference),'55000');
  await assert.rejects(run(inference,inferenceInput),e=>e.code==='55000');
  assert.deepEqual(await counts(inferenceSession),{attempts:0,evidence:0,bindings:0,rewards:0});
  throw rollback;
 }),e=>e===rollback);
 const [after]=await admin`select to_regclass('private.reading_rubrics') is not null as schema_installed,
  (select count(*)::int from private.reading_rubrics) as remaining_rubrics,
  to_regprocedure('private.reading_assessment_guard(uuid,uuid,uuid,uuid)') is not null as assessment_installed,
  pg_has_role(session_user,'smart_english_learning_gateway','SET') as can_set,
  exists(select 1 from public.content_active_publications where revision_id=${publicationId}) as publication_restored`;
 assert.deepEqual(after,{schema_installed:true,remaining_rubrics:0,assessment_installed:true,can_set:beforeRole.can_set,publication_restored:true});
 console.log('Reading Studio 07A3 migrated catalog lab: actual reviewed publication and rubric, canonical mapping, restricted actor/session, immutable metadata, mapping conflict, retirement, withdrawal and rollback PASS');
 console.log('Reading Studio 07A4B2 migrated assessment lab: same Mission scorer/evidence, reading-only no recall, mapped canonical card and receipt, exact retry, wrong session, stale revision, no-card rollback, withdrawal and rubric evidence PASS');
}

