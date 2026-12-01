// Synthetic local rollback-only fixtures on the exact fresh-replayed schema.
// Projection is disabled by migration; enable only inside this test transaction.
import assert from 'node:assert/strict';
import {recallTarget,RECALL_POLICIES} from '../src/modules/shared-learning/identity-contract.mjs';
import {createSharedRecallReviewService} from '../src/modules/shared-learning/recall-policy.mjs';
import {createRecallPostgresStore} from '../src/modules/mastery/recall-postgres-store.mjs';
import {createMissionRecallAdapter} from '../src/modules/shared-learning/mission-recall-adapter.mjs';
import {createGardenRecallAdapter} from '../src/modules/shared-learning/garden-recall-adapter.mjs';
export async function sharedEngineGatewayLab(admin,{dbUrl,learner,peer,author,reviewer,exerciseId,peerSession,stamp}){
 assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));
 assert.ok(!process.env.VERCEL,'lab only');
 const rollback=new Error('intentional shared gateway rollback');
 const [beforeRole]=await admin`select pg_has_role(session_user,'smart_english_learning_gateway','SET') as can_set`;
 await assert.rejects(admin.begin(async tx=>{
  // Never install schema in this smoke: it must come from migration replay.
  const [installed]=await tx`select
   to_regprocedure('private.shared_mission_recall_target(uuid,uuid,uuid)') is not null as gateway,
   to_regclass('private.mission_recall_sources') is not null as mission,
   to_regclass('private.garden_recall_sources') is not null as garden,
   to_regprocedure('private.shared_garden_start(uuid,uuid,text)') is not null as picker,
   (select tgenabled='D' from pg_trigger where tgrelid='private.mission_rewards'::regclass and tgname='shared_project_mission_reward') as projection_disabled`;
  assert.deepEqual(installed,{gateway:true,mission:true,garden:true,picker:true,projection_disabled:true});
  await tx.unsafe('alter table private.mission_rewards enable trigger shared_project_mission_reward');
  // Supabase's local database owner can grant this role to the existing
  // restricted test login but is not necessarily allowed to SET ROLE itself.
  // Grant SET only to the current local owner in this rollback-only transaction.
  // No persistent role membership or migration ACL is changed.
  if(!beforeRole.can_set)await tx.unsafe('grant smart_english_learning_gateway to current_user with set true');
  const asLearning=(fn,scope=tx)=>scope.savepoint(async q=>{
   await q.unsafe('set local role smart_english_learning_gateway');
   const [identity]=await q`select current_user::text as role`;
   assert.equal(identity.role,'smart_english_learning_gateway');
   const result=await fn(q);
   await q.unsafe('reset role');
   return result;
  });
  // A failed role switch must never count as an expected authorization denial.
  // Assert the actual query failure inside an inner savepoint after switching.
  const denied=(fn,code,scope=tx)=>asLearning(q=>assert.rejects(q.savepoint(fn),e=>e.code===code),scope);
  const target=async(q,user=peer,authSession=user.session)=>recallTarget((await q`select private.shared_mission_recall_target(${user.id}::uuid,${authSession}::uuid,${peerSession}::uuid) as result`)[0].result);
  for(const role of ['anon','authenticated','service_role','smart_english_studio_gateway']){
   const [{allowed}]=await tx`select has_function_privilege(${role},'private.shared_mission_recall_target(uuid,uuid,uuid)','EXECUTE') as allowed`;
   assert.equal(allowed,false);
  }
  const [{allowed}]=await tx`select has_function_privilege('smart_english_learning_gateway','private.project_mission_reward()','EXECUTE') as allowed`;
  assert.equal(allowed,false);
  await denied(q=>target(q,learner),'42501');
  await denied(q=>target(q,peer,learner.session),'42501');
  await denied(q=>q`select * from private.exercise_vocabulary_mappings`,'42501');
  assert.deepEqual(await asLearning(q=>target(q)),{kind:'exercise',exerciseVersionId:exerciseId});
  const [{id:entryId}]=await tx`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
   values(${'gateway-'+stamp},'Synthetic meaning','noun','A1','Synthetic sentence.','Local only','approved',${author.id},${reviewer.id},'Synthetic review') returning id`;
  await tx`insert into private.exercise_vocabulary_mappings(exercise_id,entry_id,entry_version,reviewer_id,review_note)
   values(${exerciseId},${entryId},1,${reviewer.id},'Synthetic mapping only')`;
  assert.deepEqual(await asLearning(q=>target(q)),{kind:'vocabulary',entryId,version:1});
  // One existing card/event store and pinned provider; no legacy card copying.
  const now='2026-01-01T00:00:00.000Z';
  const fresh={dueAt:now,lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0};
  const createCard=async(q,user)=>(await q`insert into private.recall_cards(learner_id,vocabulary_entry_id,vocabulary_entry_version,scheduler,data)
   values(${user.id},${entryId},1,${RECALL_POLICIES.exercise},${JSON.stringify(fresh)}::text::jsonb) returning id`)[0].id;
  const cardId=await createCard(tx,peer);
  await assert.rejects(tx.savepoint(q=>createCard(q,peer)),e=>e.code==='23505');
  await assert.rejects(tx.savepoint(q=>q`update private.recall_cards set vocabulary_entry_version=2 where id=${cardId}`),e=>e.code==='55000');
  await denied(q=>q`select * from private.recall_cards`,'42501');
  const review= (q,user=peer,instant=now)=>createSharedRecallReviewService(RECALL_POLICIES.exercise,{
   verifyActor:async()=>({learnerId:user.id,sessionId:user.session}),store:createRecallPostgresStore(q),clock:()=>instant});
  const request={cardId,reviewId:crypto.randomUUID(),expectedRevision:0,rating:3};
  await denied(q=>review(q,learner)(request),'42501');
  await denied(q=>review(q,{...peer,session:learner.session})(request),'42501');
  const receipt=await asLearning(q=>review(q)(request));
  assert.equal(receipt.dueAt,'2026-01-01T00:10:00.000Z');
  assert.deepEqual(await asLearning(q=>review(q,peer,receipt.dueAt)(request)),receipt);
  const later={cardId,reviewId:crypto.randomUUID(),expectedRevision:1,rating:3};
  await assert.rejects(asLearning(q=>review(q)({...request,rating:4})),/review conflict/);
  const legacy=new Error('legacy fixture rollback');
  await assert.rejects(tx.savepoint(async q=>{
   await q`insert into public.profiles(user_id) values(${peer.id}) on conflict(user_id) do nothing`;
   await q`insert into private.fsrs_cards(user_id,word_id,due_on,stability,difficulty,reviews,last_review_on)
    values(${peer.id},${entryId},'2026-01-03',2.3065,2.11810397,1,'2026-01-01')`;
   await denied(r=>review(r,peer,receipt.dueAt)(later),'55000',q);
   throw legacy;
  }),e=>e===legacy);
  // An existing mapped exercise card for learner already has real reviews.
  // A proposed vocabulary card must not silently overwrite/duplicate them.
  const legacyExercise=new Error('legacy exercise fixture rollback');
  await assert.rejects(tx.savepoint(async q=>{
   const [{id:oldId}]=await q`select id from private.recall_cards where learner_id=${learner.id} and exercise_id=${exerciseId}`;
   await denied(r=>review(r,learner)({cardId:oldId,reviewId:crypto.randomUUID(),expectedRevision:2,rating:3}),'55000',q);
   const proposedId=await createCard(q,learner);
   await denied(r=>review(r,learner)({...request,cardId:proposedId}),'55000',q);
   throw legacyExercise;
  }),e=>e===legacyExercise);
  const [recallCounts]=await tx`select revision,(select count(*)::int from private.recall_review_events where card_id=${cardId}) as events from private.recall_cards where id=${cardId}`;
  assert.deepEqual(recallCounts,{revision:1,events:1});
  // Real existing learning_prepare/commit functions, not a parallel scorer.
  const prepare=async(q,revision,key,response)=>(await q`select private.learning_prepare(${peer.id}::uuid,${peer.session}::uuid,${peerSession}::uuid,${revision}::integer,${key}::uuid,${response}::text) as result`)[0].result;
  const commit=async(q,revision,key,response,exercise,correct)=>(await q`select private.learning_commit(${peer.id}::uuid,${peer.session}::uuid,${peerSession}::uuid,${revision}::integer,${key}::uuid,${response}::text,${exercise}::uuid,${correct}::boolean,'deterministic-v1') as result`)[0].result;
  // Reject retired target rather than silently falling back to exercise identity.
  // Rehearse retirement in a savepoint, then undo it for the completion probe.
  const retired=new Error('retirement fixture rollback');
  await assert.rejects(tx.savepoint(async q=>{
   await q`update private.vocabulary_entries set review_status='retired' where id=${entryId}`;
   await denied(r=>target(r),'55000',q);
   await denied(r=>review(r,peer,receipt.dueAt)(later),'55000',q);
   assert.deepEqual(await asLearning(r=>review(r)(request),q),receipt);
   throw retired;
  }),e=>e===retired);
  // Source-bound Mission prototype: existing scorer, real DB, same transaction.
  // Roll back the whole fixture to preserve all earlier 04A/04B assertions.
  const adapterRollback=new Error('mission adapter fixture rollback');
  await assert.rejects(tx.savepoint(async q=>{
   const input={sessionId:peerSession,expectedRevision:0,idempotencyKey:crypto.randomUUID(),response:'turn-left'};
   const actor={userId:peer.id,sessionId:peer.session,isAnonymous:false};
   const adapter=createMissionRecallAdapter({transaction:fn=>asLearning(fn,q),verifyActor:async()=>actor,clock:()=>receipt.dueAt});
   const missing=new Error('missing receipt probe rollback');
   await assert.rejects(q.savepoint(async probe=>{
    await asLearning(async r=>{
     await r`select private.shared_mission_commit_with_recall(${peer.id}::uuid,${peer.session}::uuid,${peerSession}::uuid,0,${input.idempotencyKey}::uuid,${input.response}::text,${exerciseId}::uuid,true,'deterministic-v1')`;
    },probe);
    await assert.rejects(probe.savepoint(r=>r.unsafe('set constraints private.shared_mission_recall_required immediate')),e=>e.code==='55000');
    throw missing;
   }),e=>e===missing);
   const [before]=await q`select revision from private.mission_sessions where id=${peerSession}`;
   assert.equal(before.revision,0);
   // Invalid provider clock must roll back both actual attempt and source binding.
   const badClock=createMissionRecallAdapter({transaction:fn=>asLearning(fn,q),verifyActor:async()=>actor,clock:()=>now});
   await assert.rejects(badClock(input),TypeError);
   const [unchanged]=await q`select revision,(select count(*)::int from private.mission_recall_sources) as bindings from private.mission_sessions where id=${peerSession}`;
   assert.deepEqual(unchanged,{revision:0,bindings:0});
   const result=await adapter(input);
   assert.equal(result.attempt.correct,true);assert.equal(result.recall.rating,3);
   assert.equal(result.recall.reviewId,result.attempt.attemptId);
   assert.equal(result.recall.cardId,cardId);assert.equal(result.recall.revision,2);
   // Force the deferred integrity check in the lab before rolling back.
   await q.unsafe('set constraints private.shared_mission_recall_required immediate');
   assert.deepEqual(await adapter(input),result);
   await assert.rejects(adapter({...input,response:'changed'}),e=>e.code==='55000');
   await denied(r=>r`select private.shared_mission_recall_request(${learner.id}::uuid,${learner.session}::uuid,${result.attempt.attemptId}::uuid)`,'42501',q);
   await denied(r=>r`select * from private.mission_recall_sources`,'42501',q);
   const [counts]=await q`select
    (select count(*)::int from private.exercise_attempts where session_id=${peerSession}) as attempts,
    (select count(*)::int from private.mission_recall_sources) as bindings,
    (select count(*)::int from private.recall_review_events where card_id=${cardId}) as events,
    (select revision from private.recall_cards where id=${cardId}) as revision`;
   assert.deepEqual(counts,{attempts:1,bindings:1,events:2,revision:2});
   throw adapterRollback;
  }),e=>e===adapterRollback);
  const gardenRollback=new Error('garden adapter fixture rollback');
  await assert.rejects(tx.savepoint(async q=>{
   await q`insert into public.profiles(user_id) values(${peer.id}) on conflict(user_id) do nothing`;
   const [{id:dayId}]=await q`insert into private.vocabulary_sessions(user_id,local_day,cefr_cap,shared_recall)
    values(${peer.id},garden_api.local_day(),'A1',true) returning id`;
   for(let pos=1;pos<=5;pos++){
    let word=entryId;
    if(pos>1){
     const [{id}]=await q`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
      values(${'garden-'+stamp+'-'+pos},${'Synthetic '+pos},'noun','A1','Synthetic sentence.','Local only','approved',${author.id},${reviewer.id},'Synthetic review') returning id`;
     word=id;
     await q`insert into private.recall_cards(learner_id,vocabulary_entry_id,vocabulary_entry_version,scheduler,data)
      values(${peer.id},${word},1,${RECALL_POLICIES.exercise},${JSON.stringify(fresh)}::text::jsonb)`;
    }
    await q`insert into private.vocabulary_session_items(day_id,position,word_id,prompt,choices,correct_choice,example_en,is_new,shared_entry_version,shared_expected_revision)
     select ${dayId},${pos}::smallint,w.id,w.headword,array[w.meaning_vi,'Other A','Other B','Other C'],1,w.example_en,${pos>1},w.version,c.revision
     from private.vocabulary_entries w join private.recall_cards c on c.vocabulary_entry_id=w.id and c.vocabulary_entry_version=w.version and c.learner_id=${peer.id} where w.id=${word}`;
   }
   const actor={userId:peer.id,sessionId:peer.session,isAnonymous:false};
   const make=(a=actor,instant=receipt.dueAt)=>createGardenRecallAdapter({transaction:fn=>asLearning(fn,q),verifyActor:async()=>a,clock:()=>instant});
   const garden=make(),input={dayId,position:1,choice:1};
   await assert.rejects(make({userId:learner.id,sessionId:learner.session,isAnonymous:false})(input),e=>e.code==='42501');
   await assert.rejects(garden({...input,position:2}),e=>e.code==='22023');
   await assert.rejects(garden({...input,rating:4}),TypeError);
   await assert.rejects(make(actor,now)(input),TypeError);
   const [before]=await q`select count(*)::int as answered from private.vocabulary_session_items where day_id=${dayId} and chosen is not null`;
   assert.equal(before.answered,0);
   const first=await garden(input);
   assert.equal(first.recall.cardId,cardId);assert.equal(first.recall.revision,2);assert.equal(first.recall.rating,3);
   assert.deepEqual(await garden(input),first);
   await assert.rejects(garden({...input,choice:2}),e=>e.code==='22023');
   for(let pos=2;pos<=5;pos++){
    const result=await garden({dayId,position:pos,choice:pos===2?2:1});
    assert.equal(result.recall.rating,pos===2?1:3);
    assert.equal(result.state.session.answered,pos);
    assert.equal(result.state.session.completed,pos===5);
   }
   await q.unsafe('set constraints private.shared_garden_recall_required immediate');
   const [counts]=await q`select
    (select count(*)::int from private.garden_recall_sources where day_id=${dayId}) as sources,
    (select count(*)::int from private.fsrs_review_logs where source_session=${dayId}) as legacy_events,
    (select count(*)::int from private.recall_review_events r join private.garden_recall_sources b on b.review_id=r.review_id and b.card_id=r.card_id where b.day_id=${dayId}) as reviews,
    (select coalesce(sum(amount),0)::int from private.reward_ledger where user_id=${peer.id} and source_kind='vocabulary_daily' and source_key=${dayId}) as growth`;
   assert.deepEqual(counts,{sources:5,legacy_events:0,reviews:5,growth:1});
   await denied(r=>r`select * from private.garden_recall_sources`,'42501',q);
   // The legacy RPC must reject this shared session even with its original JWT actor.
   await q`select set_config('request.jwt.claim.sub',${peer.id},true)`;
   await assert.rejects(q.savepoint(r=>r`select garden_api.answer(${dayId}::uuid,1,1)`),e=>e.code==='55000');
   throw gardenRollback;
  }),e=>e===gardenRollback);
  const pickerRollback=new Error('picker fixture rollback');
  await assert.rejects(tx.savepoint(async q=>{
   await q`insert into public.profiles(user_id) values(${peer.id}) on conflict(user_id) do nothing`;
   const extra=[];
   for(let pos=1;pos<=6;pos++){
    const [{id}]=await q`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
      values(${'picker-'+stamp+'-'+pos},${'Picker '+pos},'noun','A1','Synthetic sentence.','Local only','approved',${author.id},${reviewer.id},'Synthetic review') returning id`;
    extra.push(id);
   }
   const future={...fresh,...{dueAt:'2099-01-01T00:00:00.000Z',lastReviewAt:now,stability:2,difficulty:3,reps:1,state:2}};
   await q`insert into private.recall_cards(learner_id,vocabulary_entry_id,vocabulary_entry_version,revision,scheduler,data)
     values(${peer.id},${extra[4]},1,1,${RECALL_POLICIES.exercise},${JSON.stringify(future)}::text::jsonb)`;
   await q`insert into private.fsrs_cards(user_id,word_id,due_on,stability,difficulty,reviews,last_review_on)
     values(${peer.id},${extra[5]},'2026-01-03',2,3,1,'2026-01-01')`;
   const [{ids}]=await q`select private.shared_vocabulary_pick(${peer.id}::uuid,now(),(select ordinal from public.cefr_levels where code='A1'),5) as ids`;
   assert.equal(ids.length,5);assert.equal(ids[0],entryId);assert.ok(!ids.includes(extra[4])&&!ids.includes(extra[5]));
   const [{ids:oldIds}]=await q`select private.vocabulary_pick(${peer.id}::uuid,garden_api.local_day(),(select ordinal from public.cefr_levels where code='A1'),50) as ids`;
   assert.ok(!oldIds.includes(entryId)&&!oldIds.includes(extra[4]));
   const start=async(r,a=peer)=>(await r`select private.shared_garden_start(${a.id}::uuid,${a.session}::uuid,'A1') as result`)[0].result;
   await denied(r=>start(r,{...peer,session:learner.session}),'42501',q);
   const started=await asLearning(r=>start(r),q);
   assert.equal(started.session.answered,0);assert.equal(started.session.question.position,1);
   assert.deepEqual(await asLearning(r=>start(r),q),started);
   const dayId=started.session.id;
   const items=await q`select word_id,position,correct_choice,shared_entry_version,shared_expected_revision
     from private.vocabulary_session_items where day_id=${dayId} order by position`;
   assert.deepEqual(items.map(x=>x.word_id),ids);
   assert.equal(items[0].shared_expected_revision,1);
   assert.ok(items.every(x=>x.shared_entry_version===1));
   assert.equal(items.length,5);
   const garden=createGardenRecallAdapter({transaction:fn=>asLearning(fn,q),verifyActor:async()=>({userId:peer.id,sessionId:peer.session,isAnonymous:false}),clock:()=>receipt.dueAt});
   // Mission or another trusted review may advance the card after selection.
   const stale=new Error('stale card probe rollback');
   await assert.rejects(q.savepoint(async probe=>{
    await asLearning(r=>review(r,peer,receipt.dueAt)({cardId,reviewId:crypto.randomUUID(),expectedRevision:1,rating:3}),probe);
    await denied(r=>r`select private.shared_garden_answer(${peer.id}::uuid,${peer.session}::uuid,${dayId}::uuid,1,${items[0].correct_choice}::integer)`,'55000',probe);
    throw stale;
   }),e=>e===stale);
   const first=await garden({dayId,position:1,choice:items[0].correct_choice});
   assert.equal(first.recall.cardId,cardId);assert.equal(first.recall.revision,2);
   await q.unsafe('set constraints private.shared_garden_recall_required immediate');
   // Legacy writer rejects canonical targets, even from an older legacy session.
   await assert.rejects(q.savepoint(r=>r`select private.fsrs_record_review(${peer.id}::uuid,${entryId}::uuid,${dayId}::uuid,1::smallint,garden_api.local_day(),3)`),e=>e.code==='55000');
   throw pickerRollback;
  }),e=>e===pickerRollback);
  const k1=crypto.randomUUID(),r1='turn-left';
  const p1=await asLearning(q=>prepare(q,0,k1,r1));assert.equal(p1.exerciseId,exerciseId);
  const a1=await asLearning(q=>commit(q,0,k1,r1,p1.exerciseId,true));
  assert.equal(a1.completed,false);
  const k2=crypto.randomUUID(),r2='Turn right.';
  const p2=await asLearning(q=>prepare(q,1,k2,r2));
  assert.ok(p2.exerciseId&&p2.exerciseId!==exerciseId);
  assert.deepEqual(await asLearning(q=>target(q)),{kind:'exercise',exerciseVersionId:p2.exerciseId});
  // The source ledger retains its FK to an existing learner profile. Supply
  // a profile only for this synthetic fixture, never auto-create real profiles.
  await tx`insert into public.profiles(user_id) values(${peer.id}) on conflict(user_id) do nothing`;
  // Corrupted projected receipt must abort the entire final mission commit.
  await tx`insert into private.reward_ledger(user_id,source_kind,source_key,reward_kind,amount,earned_at)
   values(${peer.id},'mission_completion_v1',${peerSession},'mission_point',1,'2000-01-01T00:00:00Z')`;
  await denied(q=>commit(q,1,k2,r2,p2.exerciseId,false),'55000');
  const [failed]=await tx`select revision,completed_at is null as pending,
   (select count(*)::int from private.exercise_attempts where session_id=${peerSession}) as attempts,
   (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${peerSession}) as evidence,
   (select count(*)::int from private.mission_rewards where session_id=${peerSession}) as rewards
   from private.mission_sessions where id=${peerSession}`;
  assert.deepEqual(failed,{revision:1,pending:true,attempts:1,evidence:1,rewards:0});
  await tx`delete from private.reward_ledger where user_id=${peer.id} and source_kind='mission_completion_v1' and source_key=${peerSession}`;
  const finished=await asLearning(q=>commit(q,1,k2,r2,p2.exerciseId,false));assert.equal(finished.completed,true);
  assert.deepEqual(await asLearning(q=>commit(q,1,k2,r2,p2.exerciseId,false)),finished);
  await denied(q=>target(q),'55000');
  const [reward]=await tx`select count(*)::int as n,coalesce(sum(l.amount),0)::int as amount,
   coalesce(bool_and(l.earned_at=r.created_at and l.amount=r.points),false) as identical
   from private.mission_rewards r join private.reward_ledger l on l.source_key=r.session_id::text
   where r.session_id=${peerSession} and l.user_id=${peer.id} and l.source_kind='mission_completion_v1' and l.reward_kind='mission_point'`;
  assert.deepEqual(reward,{n:1,amount:1,identical:true});
  // Revocation denies even replay; no new reward or direct grant.
  await tx`delete from private.user_roles where user_id=${peer.id} and role='student'`;
  await denied(q=>commit(q,1,k2,r2,p2.exerciseId,false),'42501');
  await denied(q=>review(q)(request),'42501');
  throw rollback;
 }),e=>e===rollback);
 const [after]=await admin`select to_regprocedure('private.shared_mission_recall_target(uuid,uuid,uuid)') is not null as gateway_installed,
  exists(select 1 from information_schema.columns where table_schema='private' and table_name='recall_cards' and column_name='vocabulary_entry_id') as recall_installed,
  to_regclass('private.mission_recall_sources') is not null as adapter_installed,
  to_regclass('private.garden_recall_sources') is not null as garden_installed,
  to_regprocedure('private.shared_garden_start(uuid,uuid,text)') is not null as picker_installed,
  (select tgenabled='D' from pg_trigger where tgrelid='private.mission_rewards'::regclass and tgname='shared_project_mission_reward') as projection_disabled,
  (select count(*)::int from private.exercise_vocabulary_mappings where exercise_id=${exerciseId}) as mappings,
  (select count(*)::int from private.vocabulary_sessions where user_id=${peer.id}) as garden_sessions,
  (select count(*)::int from private.recall_cards where learner_id=${peer.id}) as recall_cards,
  (select count(*)::int from private.recall_review_events where learner_id=${peer.id}) as recall_events,
  (select revision from private.mission_sessions where id=${peerSession}) as revision,
  (select count(*)::int from private.exercise_attempts where session_id=${peerSession}) as attempts,
  (select count(*)::int from private.reward_ledger where user_id=${peer.id} and source_kind='mission_completion_v1') as rewards,
  exists(select 1 from private.user_roles where user_id=${peer.id} and role='student') as role_restored`;
 assert.deepEqual(after,{gateway_installed:true,recall_installed:true,adapter_installed:true,garden_installed:true,picker_installed:true,projection_disabled:true,mappings:0,garden_sessions:0,recall_cards:0,recall_events:0,revision:0,attempts:0,rewards:0,role_restored:true});
 const [afterRole]=await admin`select pg_has_role(session_user,'smart_english_learning_gateway','SET') as can_set`;
 assert.deepEqual(afterRole,beforeRole,'temporary test role membership must roll back');
 console.log('Shared engine 04A migrated lab: owned mapped target, retirement, restricted role, atomic mission ledger projection, conflict rollback, exact replay and revocation PASS');
 console.log('Shared engine 04B migrated lab: existing recall store vocabulary identity, pinned provider, legacy history HOLD, retirement, replay and rollback PASS');
 console.log('Shared engine 04C1 migrated lab: real Mission scorer, owned source-bound recall, required receipt, atomic rollback, replay and ACL PASS');
 console.log('Shared engine 04C2 migrated lab: five Garden answers, source-bound FSRS, one growth reward, no legacy review, replay and rollback PASS');
 console.log('Shared engine 04D migrated lab: due-first shared picker, legacy/future exclusion, atomic provision, pinned revision, stale review and legacy write denial PASS');
}
