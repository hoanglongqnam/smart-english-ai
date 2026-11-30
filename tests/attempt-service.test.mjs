import test from 'node:test';
import assert from 'node:assert/strict';
import {createAttemptService,parseAttempt} from '../src/modules/missions/attempt-service.mjs';
const u='11111111-1111-4111-8111-111111111111',s='22222222-2222-4222-8222-222222222222';
const x={sessionId:u,expectedRevision:0,idempotencyKey:s,response:'turn-left'};
const result={kind:'receipt',attemptId:u,correct:true,revision:1,stepIndex:1,completed:true,answerKey:'never returned'};
const actor=async()=>({userId:u,sessionId:s,isAnonymous:false});
test('attempt contract rejects client actor, score, support and stale negative revision',()=>{for(const extra of [{correct:true},{userId:u},{support:'independent'},{expectedRevision:-1}])assert.throws(()=>parseAttempt({...x,...extra}));});
test('server scores approved envelope and returns safe receipt',async()=>{
 const run=createAttemptService({verifySession:actor,prepare:async(a,v)=>{assert.deepEqual(a,{userId:u,sessionId:s});assert.deepEqual(v,x);return {kind:'score',exerciseId:s,exercise:{id:'route-one',version:1,type:'single-choice',prompt:'Which way?',options:[{id:'turn-left',label:'Left'},{id:'turn-right',label:'Right'}]},answerKey:{exerciseId:'route-one',version:1,type:'single-choice',correctOptionId:'turn-left'}}},commit:async(a,v,score)=>{assert.deepEqual(score,{exerciseId:s,correct:true,modelVersion:'deterministic-v1'});return result;}});
 assert.equal((await run(x)).correct,true);assert.equal(Object.hasOwn(await run(x),'answerKey'),false);
});
test('idempotent receipt returns without scoring or writing again',async()=>{const run=createAttemptService({verifySession:actor,prepare:async()=>result,commit:async()=>assert.fail('unexpected commit')});assert.equal((await run(x)).attemptId,u);});
test('unauthenticated or anonymous actor never reaches persistence',async()=>{for(const a of [null,{userId:u,sessionId:s,isAnonymous:true}]){const run=createAttemptService({verifySession:async()=>a,prepare:async()=>assert.fail(),commit:async()=>assert.fail()});await assert.rejects(run(x),/AUTH_REQUIRED/);}});
