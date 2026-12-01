// Actual commits against the fresh-replayed, disposable local database.
// Distinct restricted connection pools; no privileged caller for either adapter.
// Committed synthetic fixtures survive until this CI stack is discarded.
import assert from 'node:assert/strict';
import postgres from 'postgres';
import {createGardenRecallAdapter} from '../src/modules/shared-learning/garden-recall-adapter.mjs';
import {createMissionRecallAdapter} from '../src/modules/shared-learning/mission-recall-adapter.mjs';

export async function sharedEngineConcurrencyLab(admin,{dbUrl,learningUrl,author,reviewer,gardenUser,raceUser,firstId,secondId,mission,stamp,verify}){
 assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));
 assert.ok(['127.0.0.1','localhost'].includes(learningUrl.hostname));
 assert.equal(learningUrl.username,'smart_english_learning_login');
 assert.ok(!process.env.VERCEL);
 const pool=()=>postgres(learningUrl.toString(),{ssl:false,prepare:false,max:1,connect_timeout:5});
 const a=pool(),b=pool();
 const tx=(db,fn)=>db.begin(async sql=>{
  await sql.unsafe("set local statement_timeout='10s'");
  await sql.unsafe("set local lock_timeout='10s'");
  return fn(sql);
 });
 const actor=user=>verify(user);
 const garden=(db,user,clock,transaction=fn=>tx(db,fn))=>createGardenRecallAdapter({transaction,verifyActor:()=>actor(user),clock:()=>clock});
 const missionAdapter=(db,user,clock,transaction=fn=>tx(db,fn))=>createMissionRecallAdapter({transaction,verifyActor:()=>actor(user),clock:()=>clock});
 const conflict=e=>e.code==='55000';
 const startGarden=(db,u)=>tx(db,async sql=>(await sql`select private.shared_garden_start(${u.id}::uuid,${u.session}::uuid,'A1') as result`)[0].result);
 const startMission=(db,u)=>tx(db,async sql=>(await sql`select private.learning_start(${u.id}::uuid,${u.session}::uuid,${mission}::uuid) as result`)[0].result);
 const items=dayId=>admin`select position,word_id,correct_choice,shared_expected_revision
  from private.vocabulary_session_items where day_id=${dayId} order by position`;
 const assertProjectionDisabled=async()=>{
  const [{disabled}]=await admin`select tgenabled='D' as disabled from pg_trigger where tgrelid='private.mission_rewards'::regclass and tgname='shared_project_mission_reward'`;
  assert.equal(disabled,true);
 };
 try{
  const [[pa],[pb]]=await Promise.all([a`select pg_backend_pid() as pid,current_user::text as role`,b`select pg_backend_pid() as pid,current_user::text as role`]);
  assert.notEqual(pa.pid,pb.pid);assert.equal(pa.role,'smart_english_learning_login');assert.equal(pb.role,pa.role);
  for(const user of [gardenUser,raceUser]){
   assert.equal((await actor(user)).userId,user.id);
   await admin`insert into public.profiles(user_id) values(${user.id}) on conflict(user_id) do nothing`;
   await admin`insert into private.user_roles(user_id,role) values(${user.id},'student')`;
  }
  for(let n=1;n<=6;n++){
   await admin`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
    values(${'commit-'+stamp+'-'+n},${'Committed synthetic '+n},'noun','A1','Synthetic sentence.','Local CI only','approved',${author.id},${reviewer.id},'Synthetic review')`;
  }
  await assertProjectionDisabled();
  const starts=await Promise.all(Array.from({length:8},(_,i)=>startGarden(i%2?a:b,gardenUser)));
  for(const s of starts)assert.deepEqual(s,starts[0]);
  const dayId=starts[0].session.id,chosen=await items(dayId);
  assert.equal(chosen.length,5);assert.ok(chosen.every(x=>x.shared_expected_revision===0));
  const [provisioned]=await admin`select
   (select count(*)::int from private.vocabulary_sessions where user_id=${gardenUser.id}) as sessions,
   (select count(*)::int from private.recall_cards where learner_id=${gardenUser.id}) as cards`;
  assert.deepEqual(provisioned,{sessions:1,cards:5});
  const wrong=n=>n%4+1;
  const first={dayId,position:1,choice:chosen[0].correct_choice};
  const now=new Date().toISOString(),later=new Date(Date.parse(now)+1000).toISOString();
  // Eight exact retries across separate actual transactions.
  const repeated=await Promise.all(Array.from({length:8},(_,i)=>garden(i%2?a:b,gardenUser,now)(first)));
  for(const s of repeated)assert.deepEqual(s,repeated[0]);
  const second={dayId,position:2,choice:chosen[1].correct_choice};
  const competing=await Promise.allSettled([garden(a,gardenUser,now)(second),garden(b,gardenUser,now)({...second,choice:wrong(second.choice)})]);
  assert.equal(competing.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(competing.find(x=>x.status==='rejected').reason.code,'22023');
  for(const i of chosen.slice(2,4))await garden(a,gardenUser,now)({dayId,position:i.position,choice:i.correct_choice});
  const last={dayId,position:5,choice:chosen[4].correct_choice};
  const finals=await Promise.all([garden(a,gardenUser,now)(last),garden(b,gardenUser,now)(last)]);
  assert.deepEqual(finals[0],finals[1]);assert.equal(finals[0].state.session.completed,true);
  const [gardenCounts]=await admin`select
   (select count(*)::int from private.garden_recall_sources where day_id=${dayId}) as bindings,
   (select count(*)::int from private.recall_review_events where learner_id=${gardenUser.id}) as reviews,
   (select count(*)::int from private.fsrs_review_logs where user_id=${gardenUser.id}) as legacy,
   (select count(*)::int from private.reward_ledger where user_id=${gardenUser.id} and source_kind='vocabulary_daily' and source_key=${dayId}) as rewards,
   (select sum(amount)::int from private.reward_ledger where user_id=${gardenUser.id} and source_kind='vocabulary_daily' and source_key=${dayId}) as growth`;
  assert.deepEqual(gardenCounts,{bindings:5,reviews:5,legacy:0,rewards:1,growth:1});
  // Bind both real existing Mission exercises to distinct reviewed Garden words.
  // The fixture is committed only after the earlier publication/browser probes.
  await admin`insert into private.exercise_vocabulary_mappings(exercise_id,entry_id,entry_version,reviewer_id,review_note)
   select v.exercise_id,w.id,w.version,${reviewer.id},'Synthetic concurrency review'
   from (values(${firstId}::uuid,${chosen[0].word_id}::uuid),(${secondId}::uuid,${chosen[1].word_id}::uuid)) v(exercise_id,word_id)
   join private.vocabulary_entries w on w.id=v.word_id`;
  const sessionId=await startMission(a,gardenUser);
  const input={sessionId,expectedRevision:0,idempotencyKey:crypto.randomUUID(),response:'turn-left'};
  // The same card already has a Garden event; both engines use one revision stream.
  const missionResults=await Promise.all(Array.from({length:8},(_,i)=>missionAdapter(i%2?a:b,gardenUser,later)(input)));
  for(const r of missionResults)assert.deepEqual(r,missionResults[0]);
  assert.equal(missionResults[0].recall.cardId,repeated[0].recall.cardId);
  assert.equal(missionResults[0].recall.revision,2);
  assert.equal(missionResults[0].recall.reviewId,missionResults[0].attempt.attemptId);
  // Enable projection only in this disposable local integration test.
  // Never enable it in a migration or leave it enabled after the test.
  await admin.unsafe('alter table private.mission_rewards enable trigger shared_project_mission_reward');
  const final={sessionId,expectedRevision:1,idempotencyKey:crypto.randomUUID(),response:'Turn right.'};
  const raceFinal=await Promise.allSettled([missionAdapter(a,gardenUser,later)(final),missionAdapter(b,gardenUser,later)({...final,idempotencyKey:crypto.randomUUID()})]);
  assert.equal(raceFinal.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(raceFinal.find(x=>x.status==='rejected').reason.code,'55000');
  const completed=raceFinal.find(x=>x.status==='fulfilled').value;
  assert.equal(completed.attempt.completed,true);assert.equal(completed.recall.rating,1);
  const winner=raceFinal[0].status==='fulfilled'?final:{...final,idempotencyKey:null};
  // Reconnect and replay the original key (recover exact key from authoritative attempt).
  const [{key:finalKey}]=await admin`select idempotency_key as key from private.exercise_attempts where id=${completed.attempt.attemptId}`;
  const reopened=pool();
  try{assert.deepEqual(await missionAdapter(reopened,gardenUser,later)({...winner,idempotencyKey:finalKey}),completed);}finally{await reopened.end({timeout:5});}
  const [missionCounts]=await admin`select
   (select count(*)::int from private.exercise_attempts where session_id=${sessionId}) as attempts,
   (select count(*)::int from private.assessment_evidence e join private.exercise_attempts t on t.id=e.attempt_id where t.session_id=${sessionId}) as evidence,
   (select count(*)::int from private.mission_recall_sources m join private.exercise_attempts t on t.id=m.attempt_id where t.session_id=${sessionId}) as bindings,
   (select count(*)::int from private.recall_review_events where learner_id=${gardenUser.id}) as reviews,
   (select count(*)::int from private.mission_rewards where session_id=${sessionId}) as source_rewards,
   (select count(*)::int from private.reward_ledger where user_id=${gardenUser.id} and source_kind='mission_completion_v1' and source_key=${sessionId}) as projected_rewards,
   (select coalesce(sum(amount),0)::int from private.reward_ledger where user_id=${gardenUser.id} and source_kind='mission_completion_v1' and source_key=${sessionId}) as points`;
  assert.deepEqual(missionCounts,{attempts:2,evidence:2,bindings:2,reviews:7,source_rewards:1,projected_rewards:1,points:1});
  // Separate learner: prove missing source receipt really fails COMMIT,
  // not just SET CONSTRAINTS inside an owner-controlled rollback fixture.
  const raceDay=(await startGarden(a,raceUser)).session.id;
  const raceItems=await items(raceDay);
  assert.equal(raceItems[0].word_id,chosen[0].word_id);
  const raceSession=await startMission(b,raceUser);
  const missKey=crypto.randomUUID();
  await assert.rejects(tx(a,async sql=>{
   await sql`select private.shared_mission_commit_with_recall(${raceUser.id}::uuid,${raceUser.session}::uuid,${raceSession}::uuid,0,${missKey}::uuid,'turn-left',${firstId}::uuid,true,'deterministic-v1')`;
  }),conflict);
  const [clean]=await admin`select revision,(select count(*)::int from private.exercise_attempts where session_id=${raceSession}) as attempts
   from private.mission_sessions where id=${raceSession}`;
  assert.deepEqual(clean,{revision:0,attempts:0});
  // Keep Mission's transaction open until the other actual connection proves
  // that the same learner lock is held. The Garden call must then fail stale.
  let release,ready;
  const held=new Promise(resolve=>{ready=resolve});
  const proceed=new Promise(resolve=>{release=resolve});
  const mInput={sessionId:raceSession,expectedRevision:0,idempotencyKey:crypto.randomUUID(),response:'turn-left'};
  const m=missionAdapter(a,raceUser,later,fn=>tx(a,async sql=>{
   const value=await fn(sql);ready();await proceed;return value;
  }))(mInput);
  // Attach a rejection handler immediately, and release even if the lock probe fails.
  let g;
  try{
   await Promise.race([held,m.then(()=>{throw Error('mission committed before overlap probe');})]);
   g=garden(b,raceUser,later,fn=>tx(b,async sql=>{
    try{
     const [{acquired}]=await sql`select pg_try_advisory_xact_lock(hashtextextended(${raceUser.id}::text,9341)) as acquired`;
     assert.equal(acquired,false,'independent connection must observe held learner lock');
    }finally{release();}
    return fn(sql);
   }))({dayId:raceDay,position:1,choice:raceItems[0].correct_choice});
   // Guard against an actor/connection failure before the transaction callback.
   g.catch(()=>release());
   const overlap=await Promise.allSettled([m,g]);
   assert.equal(overlap[0].status,'fulfilled');
   assert.equal(overlap[1].status,'rejected');assert.equal(overlap[1].reason.code,'55000');
   const [actual]=await admin`select
    (select count(*)::int from private.recall_review_events where learner_id=${raceUser.id}) as reviews,
    (select count(*)::int from private.garden_recall_sources where day_id=${raceDay}) as garden_bindings,
    (select count(*)::int from private.vocabulary_session_items where day_id=${raceDay} and chosen is not null) as answered,
    (select count(*)::int from private.exercise_attempts where session_id=${raceSession}) as attempts`;
   assert.deepEqual(actual,{reviews:1,garden_bindings:0,answered:0,attempts:1});
  }finally{release();await Promise.allSettled([m,...(g?[g]:[])]);}
  await admin`delete from private.user_roles where user_id=${raceUser.id} and role='student'`;
  await assert.rejects(missionAdapter(b,raceUser,later)(mInput),e=>e.code==='42501');
  console.log('Shared engine 05B committed concurrency: distinct restricted connections, 8x start/answer/mission retry, answer/revision races, one growth and mission point, real deferred COMMIT rollback, overlap lock/stale denial, reconnect and revocation PASS');
 }finally{
  await a.end({timeout:5});await b.end({timeout:5});
  await admin.unsafe('alter table private.mission_rewards disable trigger shared_project_mission_reward');
  await assertProjectionDisabled();
 }
}
