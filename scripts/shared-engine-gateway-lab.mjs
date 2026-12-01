// Synthetic local rollback-only rehearsal using the existing mission gateway.
// The candidate schema is deliberately not installed in the real app yet.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recallTarget} from '../src/modules/shared-learning/identity-contract.mjs';
const ddl=readFileSync(new URL('../supabase/drafts/shared_engine_gateway.sql',import.meta.url),'utf8');
export async function sharedEngineGatewayLab(admin,{dbUrl,learner,peer,author,reviewer,exerciseId,peerSession,stamp}){
 assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));
 assert.ok(!process.env.VERCEL,'lab only');
 const rollback=new Error('intentional shared gateway rollback');
 const [beforeRole]=await admin`select pg_has_role(session_user,'smart_english_learning_gateway','SET') as can_set`;
 await assert.rejects(admin.begin(async tx=>{
  await tx.unsafe(ddl);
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
  // Real existing learning_prepare/commit functions, not a parallel scorer.
  const prepare=async(q,revision,key,response)=>(await q`select private.learning_prepare(${peer.id}::uuid,${peer.session}::uuid,${peerSession}::uuid,${revision}::integer,${key}::uuid,${response}::text) as result`)[0].result;
  const commit=async(q,revision,key,response,exercise,correct)=>(await q`select private.learning_commit(${peer.id}::uuid,${peer.session}::uuid,${peerSession}::uuid,${revision}::integer,${key}::uuid,${response}::text,${exercise}::uuid,${correct}::boolean,'deterministic-v1') as result`)[0].result;
  // Reject retired target rather than silently falling back to exercise identity.
  // Rehearse retirement in a savepoint, then undo it for the completion probe.
  const retired=new Error('retirement fixture rollback');
  await assert.rejects(tx.savepoint(async q=>{
   await q`update private.vocabulary_entries set review_status='retired' where id=${entryId}`;
   await denied(r=>target(r),'55000',q);
   throw retired;
  }),e=>e===retired);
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
  throw rollback;
 }),e=>e===rollback);
 const [after]=await admin`select to_regprocedure('private.shared_mission_recall_target(uuid,uuid,uuid)') is null as gateway_rolled_back,
  (select revision from private.mission_sessions where id=${peerSession}) as revision,
  (select count(*)::int from private.exercise_attempts where session_id=${peerSession}) as attempts,
  (select count(*)::int from private.reward_ledger where user_id=${peer.id} and source_kind='mission_completion_v1') as rewards,
  exists(select 1 from private.user_roles where user_id=${peer.id} and role='student') as role_restored`;
 assert.deepEqual(after,{gateway_rolled_back:true,revision:0,attempts:0,rewards:0,role_restored:true});
 const [afterRole]=await admin`select pg_has_role(session_user,'smart_english_learning_gateway','SET') as can_set`;
 assert.deepEqual(afterRole,beforeRole,'temporary test role membership must roll back');
 console.log('Shared engine 04A draft: owned mapped target, retirement, restricted role, atomic mission ledger projection, conflict rollback, exact replay and revocation PASS');
}
