// Real local Auth + separate restricted DB login; no hosted credentials.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import postgres from 'postgres';
import {browserAcceptance} from './browser-acceptance.mjs';
import {missionQuestions} from '../src/modules/studios/listening-mission-fixture.mjs';
import {writingMissionQuestions} from '../src/modules/studios/writing-mission-fixture.mjs';
import {sharedEngineSchemaLab} from './shared-engine-schema-lab.mjs';
import {sharedEngineGatewayLab} from './shared-engine-gateway-lab.mjs';
import {sharedEngineConcurrencyLab} from './shared-engine-concurrency-lab.mjs';
import {sharedEngineAcceptance} from './shared-engine-acceptance.mjs';
import {readingCatalogLab} from './reading-catalog-lab.mjs';
import {readingStudioAcceptance} from './reading-studio-acceptance.mjs';
import {createAttemptService} from '../src/modules/missions/attempt-service.mjs';
import {summarizeObjectiveEvidence} from '../src/modules/mastery/objective-evidence.mjs';
import {createRecallReviewService,FSRS_TARGET} from '../src/modules/mastery/recall-review-contract.mjs';
import {createRecallPostgresStore} from '../src/modules/mastery/recall-postgres-store.mjs';
import {fsrsProvider} from '../src/modules/mastery/fsrs-provider.mjs';
// The database job installs pinned dependencies; run the real-provider tests there.
execFileSync(process.execPath,['--test',fileURLToPath(new URL('./fsrs-provider.test.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,['--test',fileURLToPath(new URL('./batch02-integration.test.mjs',import.meta.url))],{stdio:'inherit'});
// World Lab smoke runs once against the exact production build inside browserAcceptance.
const cli=new URL('../node_modules/supabase/dist/supabase.js',import.meta.url);
const st=JSON.parse(execFileSync(process.execPath,[fileURLToPath(cli),'status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const api=st.API_URL??st.api_url,key=st.PUBLISHABLE_KEY??st.ANON_KEY??st.publishable_key??st.anon_key;
const dbUrl=new URL(st.DB_URL??st.db_url);
assert.match(api,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));
const admin=postgres(dbUrl.toString(),{ssl:false,prepare:false,max:1});
let gateway,learning;
const stamp=crypto.randomUUID().replaceAll('-','').slice(0,16);
async function req(path,{method='GET',token,body}={}){
 const res=await fetch(api+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 let data;try{data=await res.json()}catch{data=null}return {status:res.status,data};
}
async function account(name){
 const email='studio-'+stamp+'-'+name+'@example.com',password='Local-only-'+crypto.randomUUID();
 const sign=await req('/auth/v1/signup',{method:'POST',body:{email,password}});assert.ok(sign.status<300);
 const login=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});assert.equal(login.status,200);
 const token=login.data.access_token,claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
 assert.equal(claims.sub,login.data.user.id);assert.ok(claims.session_id);
 return {id:claims.sub,session:claims.session_id,token,email,password};
}
try{
 const author=await account('author'),reviewer=await account('reviewer'),learner=await account('learner'),other=await account('other'),peer=await account('peer');
 await admin`insert into private.user_roles(user_id,role) values(${author.id},'editor'),(${reviewer.id},'admin'),(${other.id},'editor'),(${learner.id},'student'),(${peer.id},'student')`;
 const [{id:source}]=await admin`insert into private.content_sources(source_code,title,source_kind,source_version,rights_status,rights_evidence) values(${'source-'+stamp},'Synthetic original','original','1','approved','Local test only') returning id`;
 const [{id:curriculum}]=await admin`insert into private.curricula(code,version,grade,title,source_id) values(${'curriculum-'+stamp},1,6,'Synthetic directions',${source}) returning id`;
 const [{id:unit}]=await admin`insert into private.units(curriculum_id,code,position,title) values(${curriculum},'directions',1,'Directions') returning id`;
 const objectives=await admin`insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values(${unit},'read-route','reading','A1','Identify a destination in a written direction.'),(${unit},'give-route','interaction','A1','Give one simple direction.') returning id,code`;
 const objective=objectives.find(x=>x.code==='read-route').id;
 const [{id:concept}]=await admin`insert into private.concepts(code,title,topo_rank) values(${'direction-'+stamp},'Direction words',0) returning id`;
 await admin`insert into private.objective_concepts(objective_id,concept_id) values(${objective},${concept})`;
 // Test-only login. Fixed identifier and hex password, no interpolation of user input.
 const password=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
 await admin.unsafe("create role smart_english_studio_login login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password '"+password+"'");
 await admin`grant smart_english_studio_gateway to smart_english_studio_login`;
 const restricted=new URL(dbUrl);restricted.username='smart_english_studio_login';restricted.password=password;
 gateway=postgres(restricted.toString(),{ssl:false,prepare:false,max:4});
 async function call(actor,cmd){const [{result}]=await gateway`select private.studio_gateway_call(${actor.id}::uuid,${actor.session}::uuid,${JSON.stringify(cmd)}::text::jsonb) as result`;return result;}
 // Regression: driver must deliver a JSON object, not a JSON-encoded string.
 const probe={action:'list'};
 const [{kind,decoded}]=await gateway`select jsonb_typeof(${JSON.stringify(probe)}::text::jsonb) as kind, ${JSON.stringify(probe)}::text::jsonb as decoded`;
 assert.equal(kind,'object','gateway JSON wire type');
 assert.deepEqual(decoded,probe,'gateway JSON round trip');
 console.log('Studio gateway JSON binding PASS');
 await assert.rejects(gateway`select * from private.content_revisions`,e=>e.code==='42501');
 await assert.rejects(call(learner,{action:'list'}),e=>e.code==='42501');
 await assert.rejects(call({...author,session:reviewer.session},{action:'list'}),e=>e.code==='42501');
 const cmd={action:'submit',itemCode:'route-'+stamp,version:1,sourceId:source,objectiveId:objective,title:'A walk to the park',body:'Go straight. Turn left at the park.'};
 const {revisionId}=await call(author,cmd);
 assert.ok(revisionId);
 assert.equal((await call(other,{action:'list'})).revisions.some(x=>x.id===revisionId),false);
 await assert.rejects(call(other,{...cmd,version:2}),e=>e.code==='42501');
 await assert.rejects(call(author,{action:'review',revisionId,dimension:'pedagogy',decision:'approve',note:'Denied'}),e=>e.code==='42501');
 const queue=await call(reviewer,{action:'list'});assert.ok(queue.revisions.some(x=>x.id===revisionId));
 await call(reviewer,{action:'review',revisionId,dimension:'pedagogy',decision:'approve',note:'Synthetic pedagogy'});
 await assert.rejects(call(reviewer,{action:'publish',revisionId}),e=>e.code==='55000');
 await call(reviewer,{action:'review',revisionId,dimension:'rights',decision:'approve',note:'Synthetic rights'});
 const publishes=await Promise.all(Array.from({length:8},()=>call(reviewer,{action:'publish',revisionId})));
 assert.ok(publishes.every(p=>p.revisionId===revisionId));
 const [{n}]=await admin`select count(*)::int as n from public.content_publications where revision_id=${revisionId}`;assert.equal(n,1);
 const path='/rest/v1/content_publications?select=revision_id,title,body&revision_id=eq.'+revisionId;
 let visible=await req(path,{token:learner.token});assert.equal(visible.status,200);assert.equal(visible.data.length,1);

 // Phase 03/04: original synthetic exercises attached to the reviewed publication.
 // Operator fixture only: no claim that exercise-level editorial tooling is complete.
 const first={id:'choice-'+stamp,version:1,type:'single-choice',prompt:'Which way at the park?',options:[{id:'turn-left',label:'Left'},{id:'turn-right',label:'Right'}]};
 const second={id:'short-'+stamp,version:1,type:'short-answer',prompt:'Write the first direction.',options:[]};
 const firstKey={exerciseId:first.id,version:1,type:first.type,correctOptionId:'turn-left'};
 const secondKey={exerciseId:second.id,version:1,type:second.type,acceptedAnswers:['Go straight.']};
 async function exercise(envelope,answer,publication=revisionId){
  const [{id}]=await admin`insert into private.exercise_versions(code,version,publication_id,author_id,envelope) values(${envelope.id},1,${publication},${author.id},${JSON.stringify(envelope)}::text::jsonb) returning id`;
  await admin`insert into private.exercise_answer_keys(exercise_id,answer_key) values(${id},${JSON.stringify(answer)}::text::jsonb)`;
  await gateway`select private.exercise_review(${reviewer.id}::uuid,${reviewer.session}::uuid,${id}::uuid,'approve','Synthetic exercise and answer review')`;
  return id;
 }
 const firstId=await exercise(first,firstKey),secondId=await exercise(second,secondKey);
 const [{id:mission}]=await admin`insert into private.mission_versions(code,version,title,exercise_ids) values(${'mission-'+stamp},1,'Explore Hoi An - synthetic directions',array[${firstId}::uuid,${secondId}::uuid]) returning id`;
 const learningPassword=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
 await admin.unsafe("create role smart_english_learning_login login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password '"+learningPassword+"'");
 await admin`grant smart_english_learning_gateway to smart_english_learning_login`;
 const learningUrl=new URL(dbUrl);learningUrl.username='smart_english_learning_login';learningUrl.password=learningPassword;
 learning=postgres(learningUrl.toString(),{ssl:false,prepare:false,max:8});
 // FSRS: independent restricted connections, real provider, transaction rollback and replay.
 const recallInstant='2026-01-01T00:00:00.000Z';
 const fresh={dueAt:recallInstant,lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0};
 const [{id:recallCard}]=await admin`insert into private.recall_cards(learner_id,exercise_id,scheduler,data) values(${learner.id}::uuid,${firstId}::uuid,${FSRS_TARGET},${JSON.stringify(fresh)}::text::jsonb) returning id`;
 const recallActor={learnerId:learner.id,sessionId:learner.session};
 const reviewService=(connection,clock=()=>recallInstant,actor=recallActor)=>createRecallReviewService({verifyActor:async()=>actor,store:createRecallPostgresStore(connection),scheduler:fsrsProvider,clock});
 const reviewId=crypto.randomUUID(),request={cardId:recallCard,reviewId,expectedRevision:0,rating:3};
 // SQL must reject malformed input even when called directly by the restricted gateway.
 const malformedNext={...fsrsProvider.next(fresh,3,recallInstant),lapses:null};
 const malformedCard={learnerId:learner.id,cardId:recallCard,revision:1,scheduler:FSRS_TARGET,data:malformedNext};
 const malformedReceipt={learnerId:learner.id,cardId:recallCard,reviewId:crypto.randomUUID(),expectedRevision:0,revision:1,rating:3,reviewedAt:recallInstant,dueAt:malformedNext.dueAt,scheduler:FSRS_TARGET};
 await assert.rejects(createRecallPostgresStore(learning).commit({actor:recallActor,expectedRevision:0,card:malformedCard,receipt:malformedReceipt}),e=>e.code==='22023');
 const [{revision:untouchedRevision}]=await admin`select revision from private.recall_cards where id=${recallCard}::uuid`;assert.equal(untouchedRevision,0);
 const [{n:untouchedEvents}]=await admin`select count(*)::int as n from private.recall_review_events where card_id=${recallCard}::uuid`;assert.equal(untouchedEvents,0);
 await assert.rejects(learning`select * from private.recall_cards`,e=>e.code==='42501');
 await assert.rejects(reviewService(learning,()=>recallInstant,{learnerId:peer.id,sessionId:peer.session})(request),e=>e.code==='42501');
 await assert.rejects(reviewService(learning,()=>recallInstant,{learnerId:learner.id,sessionId:peer.session})(request),e=>e.code==='42501');
 const repeated=await Promise.all(Array.from({length:8},()=>reviewService(learning)(request)));
 for(const receipt of repeated) assert.deepEqual(receipt,repeated[0]);
 const [{n:events1}]=await admin`select count(*)::int as n from private.recall_review_events where card_id=${recallCard}::uuid`;assert.equal(events1,1);
 const later=repeated[0].dueAt;
 const competing=await Promise.allSettled([1,2].map(()=>reviewService(learning,()=>later)({cardId:recallCard,reviewId:crypto.randomUUID(),expectedRevision:1,rating:3})));
 assert.equal(competing.filter(x=>x.status==='fulfilled').length,1);
 const [{n:events2}]=await admin`select count(*)::int as n from private.recall_review_events where card_id=${recallCard}::uuid`;assert.equal(events2,2);
 await assert.rejects(admin`delete from private.recall_review_events where card_id=${recallCard}::uuid`,e=>e.code==='55000');
 const restarted=postgres(learningUrl.toString(),{ssl:false,prepare:false,max:2});
 try {assert.deepEqual(await reviewService(restarted)(request),repeated[0]);} finally {await restarted.end();}
 const current=competing.find(x=>x.status==='fulfilled').value;
 const rollbackRequest={cardId:recallCard,reviewId:crypto.randomUUID(),expectedRevision:2,rating:3};
 await assert.rejects(learning.begin(async tx=>{await reviewService(tx,()=>current.dueAt)(rollbackRequest);throw new Error('rollback probe');}),/rollback probe/);
 const [{n:events3}]=await admin`select count(*)::int as n from private.recall_review_events where card_id=${recallCard}::uuid`;assert.equal(events3,2);
 console.log('FSRS provider, restricted session, concurrency, replay, rollback, reconnect PASS');
 const denied=e=>e.code==='42501',conflict=e=>e.code==='55000';
 async function list(user){const [{result}]=await learning`select private.learning_list(${user.id}::uuid,${user.session}::uuid) as result`;return result}
 async function start(user){const [{result}]=await learning`select private.learning_start(${user.id}::uuid,${user.session}::uuid,${mission}::uuid) as result`;return result}
 async function state(user,sessionId){const [{result}]=await learning`select private.learning_state(${user.id}::uuid,${user.session}::uuid,${sessionId}::uuid) as result`;return result}
 async function prepare(a,x){const [{result}]=await learning`select private.learning_prepare(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text) as result`;return result}
 async function commit(a,x,s){const [{result}]=await learning`select private.learning_commit(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text,${s.exerciseId}::uuid,${s.correct}::boolean,${s.modelVersion}::text) as result`;return result}
 // Auth provider verifies the token before trusted actor binding, not a client-supplied ID.
 const service=user=>createAttemptService({verifySession:async()=>{
  const verified=await req('/auth/v1/user',{token:user.token});
  if(verified.status!==200||verified.data.id!==user.id||verified.data.is_anonymous!==false)return null;
  return {userId:user.id,sessionId:user.session,isAnonymous:false};
 },prepare,commit});
 const submit=service(learner),peerSubmit=service(peer);
 await assert.rejects(learning`select * from private.exercise_answer_keys`,denied);
 await assert.rejects(learning`select private.studio_gateway_call(${author.id}::uuid,${author.session}::uuid,'{"action":"list"}'::jsonb)`,denied);
 await assert.rejects(gateway`select private.learning_list(${learner.id}::uuid,${learner.session}::uuid)`,denied);
 await assert.rejects(list(author),denied);
 const initial=await list(learner);assert.ok(initial.some(m=>m.id===mission&&m.sessionId===null&&m.stepCount===2));
 const starts=await Promise.all(Array.from({length:8},()=>start(learner)));
 const sessionId=starts[0];assert.ok(starts.every(x=>x===sessionId));
 const peerSession=await start(peer);assert.notEqual(peerSession,sessionId);
 await assert.rejects(state(peer,sessionId),denied);
 await assert.rejects(state({...learner,session:peer.session},sessionId),denied);
 const before=await state(learner,sessionId);
 assert.equal(before.revision,0);assert.equal(before.stepIndex,0);assert.deepEqual(before.exercise,first);
 assert.equal(Object.hasOwn(before,'answerKey'),false);assert.equal(Object.hasOwn(before,'userId'),false);
 const attempt={sessionId,expectedRevision:0,idempotencyKey:crypto.randomUUID(),response:'turn-left'};
 await assert.rejects(peerSubmit(attempt),denied);
 await assert.rejects(submit({...attempt,correct:true}),TypeError);
 const retries=await Promise.all(Array.from({length:8},()=>submit(attempt)));
 assert.ok(retries.every(x=>x.attemptId===retries[0].attemptId&&x.correct===true&&x.revision===1&&!x.completed));
 assert.ok(retries.every(x=>!Object.hasOwn(x,'answerKey')));
 await assert.rejects(submit({...attempt,response:'turn-right'}),conflict);
 await assert.rejects(submit({...attempt,idempotencyKey:crypto.randomUUID()}),conflict);
 const next=await state(learner,sessionId);
 assert.equal(next.revision,1);assert.equal(next.stepIndex,1);assert.equal(next.lastCorrect,true);assert.deepEqual(next.exercise,second);
 // Different keys racing on the same revision: exactly one accepted response.
 async function evidence(user,objectiveId=objective){
  const [{result}]=await learning`select private.learning_objective_evidence(${user.id}::uuid,${user.session}::uuid,${objectiveId}::uuid) as result`;
  return summarizeObjectiveEvidence(result,{learnerId:user.id,objectiveId});
 }
 await assert.rejects(learning`select * from private.assessment_evidence`,denied);
 await assert.rejects(evidence({...learner,session:peer.session}),denied);
 assert.equal((await evidence(peer)).uniqueAttempts,0);
 assert.equal((await evidence(learner)).uniqueAttempts,1);
 const finalA={sessionId,expectedRevision:1,idempotencyKey:crypto.randomUUID(),response:'Turn right.'};
 const finalB={...finalA,idempotencyKey:crypto.randomUUID()};
 const readDuring=Promise.all(Array.from({length:8},()=>evidence(learner)));
 const results=await Promise.allSettled([submit(finalA),submit(finalB)]);
 for(const snapshot of await readDuring){
  assert.ok([1,2].includes(snapshot.uniqueAttempts));
  assert.equal(snapshot.uniqueAttempts,snapshot.counts.independent);
  assert.equal(snapshot.counts.independentCorrect,1);
  assert.equal(snapshot.counts.independentIncorrect,snapshot.uniqueAttempts-1);
 }
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 const rejected=results.find(x=>x.status==='rejected');assert.equal(rejected.reason.code,'55000');
 const winner=results[0].status==='fulfilled'?finalA:finalB;
 const finalReceipt=results.find(x=>x.status==='fulfilled').value;
 assert.equal(finalReceipt.correct,false);assert.equal(finalReceipt.completed,true);
 assert.deepEqual(await submit(winner),finalReceipt);
 const summary=await evidence(learner);
 assert.equal(summary.uniqueAttempts,2);
 assert.equal(summary.coverage.distinctExerciseVersions,2);
 assert.equal(summary.counts.independentCorrect,1);
 assert.equal(summary.counts.independentIncorrect,1);
 assert.equal(summary.mastery,'unknown');
 assert.equal((await evidence(peer)).uniqueAttempts,0);
 console.log('Mastery objective evidence: exact retries, scoped ownership and concurrent snapshot PASS');
 const finished=await state(learner,sessionId);assert.equal(finished.completed,true);assert.equal(finished.stepIndex,2);assert.equal(finished.exercise,null);assert.equal(finished.lastCorrect,false);
 const [counts]=await admin`select (select count(*)::int from private.exercise_attempts where session_id=${sessionId}) as attempts,
 (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${sessionId}) as evidence,
 (select count(*)::int from private.mission_rewards where session_id=${sessionId}) as rewards,
 (select coalesce(sum(points),0)::int from private.mission_rewards where session_id=${sessionId}) as points,
 (select count(*)::int from private.assessment_evidence e join private.exercise_attempts a on a.id=e.attempt_id where a.session_id=${sessionId} and e.correct) as correct`;
 assert.deepEqual(counts,{attempts:2,evidence:2,rewards:1,points:1,correct:1});
 await readingCatalogLab(admin,{dbUrl,learner,peer,author,reviewer,publicationId:revisionId,source,stamp});
 await sharedEngineSchemaLab(admin,{dbUrl,learner,author,reviewer,peer,exerciseId:firstId,sessionId,peerSession,stamp});
 await sharedEngineGatewayLab(admin,{dbUrl,learner,peer,author,reviewer,exerciseId:firstId,peerSession,stamp});
 const pending={sessionId:peerSession,expectedRevision:0,idempotencyKey:crypto.randomUUID(),response:'turn-left'};
 const preparedBeforeWithdrawal=await prepare({userId:peer.id,sessionId:peer.session},pending);
 assert.equal(preparedBeforeWithdrawal.exerciseId,firstId);
 console.log('Learning integration: two exercise types, 8 start/attempt retries, revision race, evidence and reward PASS');
 const browserStudent=await account('browser-student'),sharedBrowserStudent=await account('shared-browser-garden');
 await admin`insert into private.user_roles(user_id,role) values(${browserStudent.id},'student'),(${sharedBrowserStudent.id},'student')`;
 // Separate reviewed exercise versions for the shared browser fixture.
 const sharedFirst={...first,id:'shared-choice-'+stamp},sharedSecond={...second,id:'shared-short-'+stamp};
 const sharedFirstId=await exercise(sharedFirst,{...firstKey,exerciseId:sharedFirst.id});
 const sharedSecondId=await exercise(sharedSecond,{...secondKey,exerciseId:sharedSecond.id});
 const sharedMissionTitle='Shared recall - synthetic directions';
 const [{id:sharedMissionId}]=await admin`insert into private.mission_versions(code,version,title,exercise_ids)
 values(${'shared-mission-'+stamp},1,${sharedMissionTitle},array[${sharedFirstId}::uuid,${sharedSecondId}::uuid]) returning id`;
 const readingEnvelope={id:'reading-browser-'+stamp,version:1,type:'single-choice',taskKind:'reading-comprehension',prompt:'Where should you turn left?',options:[{id:'option-a',label:'At the park'},{id:'option-b',label:'At the museum'}]};
 const readingId=await exercise(readingEnvelope,{exerciseId:readingEnvelope.id,version:1,type:'single-choice',correctOptionId:'option-a'});
 await admin`insert into private.reading_rubrics(exercise_id,reviewer_id,dimension,criterion,recall_intent)
 values(${readingId},${reviewer.id},'literal','Identify the park as the turning point. Internal rubric only.','none')`;
 const assessmentStudent=await account('reading-assessment-browser');
 await admin`insert into private.user_roles(user_id,role) values(${assessmentStudent.id},'student')`;
 const assessmentEnvelope={...readingEnvelope,id:'reading-assessment-browser-'+stamp};
 const assessmentId=await exercise(assessmentEnvelope,{exerciseId:assessmentEnvelope.id,version:1,type:'single-choice',correctOptionId:'option-a'});
 await admin`insert into private.reading_rubrics(exercise_id,reviewer_id,dimension,criterion,recall_intent)
 values(${assessmentId},${reviewer.id},'literal','Internal assessment rubric only.','none')`;
 const [{id:assessmentMission}]=await admin`insert into private.mission_versions(code,version,title,exercise_ids)
 values(${'reading-assessment-browser-mission-'+stamp},1,'Reading assessment synthetic mission',array[${assessmentId}::uuid]) returning id`;
 const [{id:contextWord}]=await admin`insert into private.vocabulary_entries(headword,meaning_vi,part_of_speech,cefr_code,example_en,source_label,review_status,language_reviewer,rights_reviewer,review_note)
 values('straight','thẳng','adverb','A1','Go straight.','Synthetic original','approved',${author.id},${reviewer.id},'Synthetic contextual review') returning id`;
 const options=(...labels)=>labels.map((label,i)=>({id:'item-'+(i+1),label}));
 const variants=[
  {key:'cloze',envelope:{type:'cloze-choice',prompt:'Go ___ and turn ___ at the park.',options:[],slots:[options('straight','back'),options('left','right')]},answer:{correctSlots:['item-1','item-1']},dimension:'literal'},
  {key:'open-cloze',envelope:{type:'multi-blank',taskKind:'open-cloze',prompt:'Go ___ and turn ___.',options:[]},answer:{acceptedSlots:[['straight'],['left']]},dimension:'literal'},
  {key:'gapped',envelope:{type:'gapped-text',prompt:'Follow these directions: ___ Then: ___',options:options('Go straight.','Turn left at the park.','Turn right at the museum.')},answer:{correctGaps:['item-1','item-2']},dimension:'literal'},
  {key:'context',envelope:{type:'single-choice',taskKind:'reading-comprehension',prompt:'What does “straight” mean in this direction?',options:options('Without turning','Backwards')},answer:{correctOptionId:'item-1'},dimension:'vocabulary_context'}
 ];
 const assessmentVariants=[];
 for(const v of variants){
  const envelope={...v.envelope,id:'reading-variant-'+v.key+'-'+stamp,version:1};
  const exerciseId=await exercise(envelope,{exerciseId:envelope.id,version:1,type:envelope.type,...v.answer});
  if(v.key==='context')await admin`insert into private.exercise_vocabulary_mappings(exercise_id,entry_id,entry_version,reviewer_id,review_note)
   values(${exerciseId},${contextWord},1,${reviewer.id},'Synthetic contextual sense binding')`;
  await admin`insert into private.reading_rubrics(exercise_id,reviewer_id,dimension,criterion,recall_intent)
   values(${exerciseId},${reviewer.id},${v.dimension},'Internal variant rubric only.',${v.key==='context'?'single-vocabulary':'none'})`;
  const [{id:missionId}]=await admin`insert into private.mission_versions(code,version,title,exercise_ids)
   values(${'reading-variant-mission-'+v.key+'-'+stamp},1,${'Reading variant '+v.key},array[${exerciseId}::uuid]) returning id`;
  assessmentVariants.push({key:v.key,exerciseId,missionId});
 }
 // A distinct reviewed synthetic listening objective and publication; never publish transcript as body.
 const listeningStudent=await account('listening-mission-browser');
 await admin`insert into private.user_roles(user_id,role) values(${listeningStudent.id},'student')`;
 const [{id:listeningObjective}]=await admin`insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values(${unit},'listen-bus','listening','A1','Identify explicit details in a spoken announcement.') returning id`;
 const {revisionId:listeningPublication}=await call(author,{action:'submit',itemCode:'listen-bus-'+stamp,version:1,sourceId:source,objectiveId:listeningObjective,title:'School bus announcement',body:'Listen to the announcement and answer the question.'});
 await call(reviewer,{action:'review',revisionId:listeningPublication,dimension:'pedagogy',decision:'approve',note:'Synthetic lab only'});
 await call(reviewer,{action:'review',revisionId:listeningPublication,dimension:'rights',decision:'approve',note:'Original synthetic lab only'});
 await call(reviewer,{action:'publish',revisionId:listeningPublication});
 const listeningIds=[];
 for(const [i,q] of missionQuestions.entries()){
  const envelope={id:'listen-bus-'+i+'-'+stamp,version:1,type:'single-choice',prompt:q.prompt,options:q.options};
  listeningIds.push(await exercise(envelope,{exerciseId:envelope.id,version:1,type:'single-choice',correctOptionId:q.correctOptionId},listeningPublication));
 }
 const [{id:listeningMission}]=await admin`insert into private.mission_versions(code,version,title,exercise_ids) values(${'listen-bus-mission-'+stamp},1,'Listening — School bus',array[${listeningIds[0]}::uuid,${listeningIds[1]}::uuid]) returning id`;
 const writingStudent=await account('writing-mission-browser');
 await admin`insert into private.user_roles(user_id,role) values(${writingStudent.id},'student')`;
 const [{id:writingObjective}]=await admin`insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values(${unit},'write-school','writing','A1','Produce constrained simple sentences about school routines.') returning id`;
 const {revisionId:writingPublication}=await call(author,{action:'submit',itemCode:'write-school-'+stamp,version:1,sourceId:source,objectiveId:writingObjective,title:'School routines',body:'Write each sentence following the given prompt.'});
 await call(reviewer,{action:'review',revisionId:writingPublication,dimension:'pedagogy',decision:'approve',note:'Synthetic lab only'});
 await call(reviewer,{action:'review',revisionId:writingPublication,dimension:'rights',decision:'approve',note:'Original synthetic lab only'});
 await call(reviewer,{action:'publish',revisionId:writingPublication});
 const writingIds=[];
 for(const [i,q] of writingMissionQuestions.entries()){
  const envelope={id:'write-school-'+i+'-'+stamp,version:1,type:'short-answer',prompt:q.prompt,options:[]};
  writingIds.push(await exercise(envelope,{exerciseId:envelope.id,version:1,type:envelope.type,acceptedAnswers:q.acceptedAnswers},writingPublication));
 }
 const [{id:writingMission}]=await admin`insert into private.mission_versions(code,version,title,exercise_ids) values(${'write-school-mission-'+stamp},1,'Writing — School routines',array[${writingIds[0]}::uuid,${writingIds[1]}::uuid]) returning id`;
 // Original challenge exercises use existing reviewed publication and canonical Mission persistence.
 const engagementConfigs=[];
 for(const challenge of [
  {key:'arena',title:'Arena — Nhiệm vụ giao tiếp',body:'A classmate needs help in the school library. Read the short dialogue and choose a polite request or reply.',items:[['Choose a polite request for help.',['Can you help me, please?','Help yesterday.','I am help.'],0],['Choose a reply to Thank you.',['I am twelve.','You are welcome.','Turn right.'],1]]},
  {key:'mini-game',title:'Mini Game — Nhiệm vụ từ vựng',body:'Read signs for a bus station and phrases about a daily routine. Select the word or phrase matching the meaning.',items:[['Which place has buses?',['Bus station','Library','Kitchen'],0],['Which phrase means trước bữa sáng?',['After school','Before breakfast','At night'],1]]}
 ]){
  const [{id:objectiveId}]=await admin`insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values(${unit},${'engage-'+challenge.key},'reading','A1','Recognize meaning in short written scenarios.') returning id`;
  const {revisionId:publication}=await call(author,{action:'submit',itemCode:'engage-'+challenge.key+'-'+stamp,version:1,sourceId:source,objectiveId,title:challenge.title,body:challenge.body});
  await call(reviewer,{action:'review',revisionId:publication,dimension:'pedagogy',decision:'approve',note:'Synthetic lab only'});
  await call(reviewer,{action:'review',revisionId:publication,dimension:'rights',decision:'approve',note:'Original synthetic lab only'});
  await call(reviewer,{action:'publish',revisionId:publication});
  const ids=[];
  for(const [i,[prompt,labels,correct]] of challenge.items.entries()){
   const envelope={id:'engage-'+challenge.key+'-'+i+'-'+stamp,version:1,type:'single-choice',prompt,options:labels.map((label,j)=>({id:'option-'+(j+1),label}))};
   ids.push(await exercise(envelope,{exerciseId:envelope.id,version:1,type:'single-choice',correctOptionId:'option-'+(correct+1)},publication));
  }
  const [{id:missionId}]=await admin`insert into private.mission_versions(code,version,title,exercise_ids) values(${'engage-'+challenge.key+'-'+stamp},1,${challenge.title},array[${ids[0]}::uuid,${ids[1]}::uuid]) returning id`;
  engagementConfigs.push({missionId,objectiveId,title:challenge.title,items:challenge.items});
 }
 await browserAcceptance({engagementConfigs,writingStudent,writingMission,writingObjective,listeningStudent,listeningMission,listeningObjective,assessmentVariants,contextWord,assessmentStudent,assessmentId,assessmentMission,retireAssessment:async()=>gateway`select private.exercise_retire(${reviewer.id}::uuid,${reviewer.session}::uuid,${assessmentId}::uuid,'Synthetic assessment withdrawal')`,readingId,retireReading:async()=>gateway`select private.exercise_retire(${reviewer.id}::uuid,${reviewer.session}::uuid,${readingId}::uuid,'Synthetic browser withdrawal')`,api,key,studioDb:restricted.toString(),learningDb:learningUrl.toString(),author,reviewer,student:browserStudent,source,objective,publicationId:revisionId,stamp,missionTitle:'Explore Hoi An - synthetic directions',admin,sharedGardenStudent:sharedBrowserStudent,sharedMission:{id:sharedMissionId,title:sharedMissionTitle,firstId:sharedFirstId,secondId:sharedSecondId}});

 // Keep committed synthetic fixtures separate from all earlier regression probes.
 const sharedGardenStudent=await account('shared-garden'),sharedRaceStudent=await account('shared-race');
 await sharedEngineConcurrencyLab(admin,{dbUrl,learningUrl,author,reviewer,gardenUser:sharedGardenStudent,raceUser:sharedRaceStudent,firstId,secondId,mission,stamp,verify:async user=>{
  const checked=await req('/auth/v1/user',{token:user.token});
  if(checked.status!==200||checked.data.id!==user.id||checked.data.is_anonymous!==false)return null;
  return {userId:user.id,sessionId:user.session,isAnonymous:false};
 }});

 await sharedEngineAcceptance(admin,{dbUrl,browserLearner:sharedBrowserStudent,gardenLearner:sharedGardenStudent,raceLearner:sharedRaceStudent});
 const readingScope={dbUrl,learner:assessmentStudent,objective,publicationId:revisionId,previewId:readingId,activities:[{key:'literal',exerciseId:assessmentId,missionId:assessmentMission},...assessmentVariants],contextWord};
 await readingStudioAcceptance(admin,readingScope);

 await admin`update private.content_sources set rights_status='rejected' where id=${source}`;
 await readingStudioAcceptance(admin,{...readingScope,withdrawn:true});
 assert.deepEqual(await reviewService(learning)(request),repeated[0]);
 await assert.rejects(reviewService(learning,()=>current.dueAt)(rollbackRequest),conflict);
 // Revocation between prepare and commit must block the write and safe reads.
 await assert.rejects(commit({userId:peer.id,sessionId:peer.session},pending,{exerciseId:firstId,correct:true,modelVersion:'deterministic-v1'}),conflict);
 await assert.rejects(state(peer,peerSession),conflict);
 await assert.rejects(start(peer),conflict);
 assert.ok(!(await list(peer)).some(m=>m.id===mission));
 const [{n:peerAttempts}]=await admin`select count(*)::int as n from private.exercise_attempts where session_id=${peerSession}`;assert.equal(peerAttempts,0);
 await admin`delete from private.user_roles where user_id=${learner.id} and role='student'`;
 await assert.rejects(reviewService(learning)(request),denied);
 await assert.rejects(list(learner),denied);
 await assert.rejects(evidence(learner),denied);
 console.log('Learning withdrawal between prepare/commit, ownership and role revocation PASS');

 visible=await req(path,{token:learner.token});assert.equal(visible.status,200);assert.equal(visible.data.length,0);
 await assert.rejects(call(reviewer,{action:'publish',revisionId}),e=>e.code==='55000');
 await admin`delete from private.user_roles where user_id=${reviewer.id} and role='admin'`;
 await assert.rejects(call(reviewer,{action:'list'}),e=>e.code==='42501');
 const logout=await req('/auth/v1/logout?scope=local',{method:'POST',token:author.token});assert.ok(logout.status<300);
 await assert.rejects(call(author,{action:'list'}),e=>e.code==='42501');
 console.log('Studio real Auth / restricted login / eight concurrent publishes / withdrawal PASS');
}finally{if(learning)await learning.end({timeout:5});if(gateway)await gateway.end({timeout:5});await admin.end({timeout:5});}
