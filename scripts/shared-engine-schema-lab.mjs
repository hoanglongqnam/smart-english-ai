// Isolated PostgreSQL transaction rehearsal on trusted synthetic smoke fixtures.
// Require the migration from fresh local replay. All fixture writes roll back.
import assert from 'node:assert/strict';
import {reconcileRewards} from '../src/modules/shared-learning/identity-contract.mjs';
export async function sharedEngineSchemaLab(admin,{dbUrl,learner,author,reviewer,peer,exerciseId,sessionId,peerSession,stamp}){
 assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname),'local synthetic database only');
 assert.ok(!process.env.VERCEL,'lab only');
 const rollback=new Error('intentional shared-engine draft rollback');
 await assert.rejects(admin.begin(async tx=>{
  // Never create missing schema in the smoke test: fresh replay must have installed it.
  const [{installed}]=await tx`select to_regclass('private.exercise_vocabulary_mappings') is not null as installed`;
  assert.equal(installed,true,'shared engine migration must be applied');
  const [{rls}]=await tx`select relrowsecurity as rls from pg_class where oid='private.exercise_vocabulary_mappings'::regclass`;
  assert.equal(rls,true);
  for(const role of ['anon','authenticated','service_role','smart_english_learning_gateway','smart_english_studio_gateway']){
   const [acl]=await tx`select has_table_privilege(${role},'private.exercise_vocabulary_mappings','SELECT') as read,
    has_table_privilege(${role},'private.exercise_vocabulary_mappings','INSERT') as write,
    has_function_privilege(${role},'private.reconcile_mission_reward(uuid)','EXECUTE') as grant`;
   assert.deepEqual(acl,{read:false,write:false,grant:false});
  }
  await tx`insert into public.profiles(user_id) values(${learner.id}),(${peer.id}) on conflict(user_id) do nothing`;
  const [{id:entryId}]=await tx`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
    values(${'fixture-'+stamp},'Synthetic meaning','noun','A1','Synthetic sentence.','Local only','approved',${author.id},${reviewer.id},'Synthetic review') returning id`;
  const [{id:draftId}]=await tx`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label)
   values(${'draft-'+stamp},'Draft meaning','noun','A1','Draft.','Local only') returning id`;
  const denied=async(fn,code)=>assert.rejects(tx.savepoint(fn),e=>e.code===code);
  const map=(q,entry,version,actor)=>q`insert into private.exercise_vocabulary_mappings(exercise_id,entry_id,entry_version,reviewer_id,review_note)
    values(${exerciseId},${entry},${version},${actor},'Synthetic mapping only')`;
  await denied(q=>map(q,entryId,1,author.id),'42501');
  await denied(q=>map(q,draftId,1,reviewer.id),'55000');
  await denied(q=>map(q,entryId,2,reviewer.id),'55000');
  await map(tx,entryId,1,reviewer.id);
  await denied(q=>map(q,entryId,1,reviewer.id),'23505');
  await denied(q=>q`update private.exercise_vocabulary_mappings set review_note='Changed' where exercise_id=${exerciseId}`,'55000');
  await denied(q=>q`update private.vocabulary_entries set meaning_vi='Changed' where id=${entryId}`,'55000');
  await tx`update private.vocabulary_entries set review_status='retired' where id=${entryId}`;
  await denied(q=>q`update private.vocabulary_entries set review_status='approved' where id=${entryId}`,'55000');
  await tx`select private.reward_grant(${learner.id}::uuid,'daily_checkin','2026-01-01','dew',20)`;
  await tx`select private.reward_grant(${learner.id}::uuid,'vocabulary_daily',${crypto.randomUUID()},'garden_growth',1)`;
  await denied(q=>q`select private.reconcile_mission_reward(${peerSession}::uuid)`,'55000');
  await tx`select private.reconcile_mission_reward(${sessionId}::uuid)`;
  await tx`select private.reconcile_mission_reward(${sessionId}::uuid)`;
  const rows=await tx`select user_id as "learnerId",source_kind as "sourceKind",source_key as "sourceKey",reward_kind as unit,amount
   from private.reward_ledger where user_id=${learner.id}`;
  assert.deepEqual(reconcileRewards(learner.id,rows),{uniqueEvents:3,duplicateEvents:0,totals:{dew:20,garden_growth:1,mission_point:1}});
  await denied(q=>q`insert into private.reward_ledger(user_id,source_kind,source_key,reward_kind,amount)
   values(${learner.id},'mission_completion_v1',${crypto.randomUUID()},'dew',20)`,'23514');
  // Corrupted timestamp must not be accepted as an exact source replay.
  await tx`update private.reward_ledger set earned_at=earned_at+interval '1 second' where user_id=${learner.id} and source_kind='mission_completion_v1'`;
  await denied(q=>q`select private.reconcile_mission_reward(${sessionId}::uuid)`,'55000');
  throw rollback;
 }),e=>e===rollback);
 const [after]=await admin`select to_regclass('private.exercise_vocabulary_mappings') is not null as installed,
  (select count(*)::int from private.exercise_vocabulary_mappings where exercise_id=${exerciseId}) as mappings,
  (select count(*)::int from private.reward_ledger where user_id=${learner.id} and source_kind='mission_completion_v1') as rewards,
  (select count(*)::int from private.vocabulary_entries where headword in (${'fixture-'+stamp},${'draft-'+stamp})) as words`;
 assert.deepEqual(after,{installed:true,mappings:0,rewards:0,words:0});
 console.log('Shared engine 03 migrated schema: mapping review, immutable identity, ACL, typed reward source/replay/conflict and fixture rollback PASS');
}
