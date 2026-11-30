import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyTransition} from '../automation/event-controller.mjs';
const head='a'.repeat(40),newHead='b'.repeat(40);
const state={schemaVersion:1,repository:'hoanglongqnam/smart-english-ai',branch:'feat/learning-slice-batch-01',pullRequest:6,batch:'01',mode:'lab-only',maxFixes:3,completed:[],active:{id:'a',status:'candidate',fixes:0},queue:[{id:'b',scope:'next'},{id:'review',scope:'manual',manualGate:true}],hold:null};
const before={head,state,decision:{action:'ADVANCE',head,ciRunId:42,attempt:1,step:'a',next:'b',gate:'PASS_LAB'}};
const after={head:newHead,state:{...state,completed:[{id:'a',sha:head,ciRunId:42,gate:'PASS_LAB'}],active:{id:'b',status:'candidate',fixes:0},queue:state.queue.slice(1)}};
test('advancement needs exact checkpoint and new head',()=>{
 assert.equal(verifyTransition(before,after),newHead);
 for(const bad of [{...after,head},{...after,state},{...after,state:{...after.state,completed:[{...after.state.completed[0],ciRunId:43}]}},{...after,state:{...after.state,queue:[]}}])assert.throws(()=>verifyTransition(before,bad));
});
test('repair consumes one fix and cannot skip a checkpoint',()=>{
 const fix={...before,decision:{action:'FIX',head,ciRunId:42,attempt:1,step:'a'}};
 const repaired={head:newHead,state:{...state,active:{...state.active,fixes:1}}};
 assert.equal(verifyTransition(fix,repaired),newHead);
 assert.throws(()=>verifyTransition(fix,after));
 assert.throws(()=>verifyTransition(fix,{...repaired,state:{...repaired.state,active:{...state.active,fixes:0}}}));
 assert.throws(()=>verifyTransition(fix,{...repaired,state:{...repaired.state,hold:'operator review'}}));
});
test('unrelated branch progress and manual gate do not count as successful dispatch',()=>{
 const manual={...before,state:{...state,queue:[state.queue[1]]},decision:{...before.decision,next:'review'}};
 assert.throws(()=>verifyTransition(manual,after));
 assert.throws(()=>verifyTransition({...before,decision:{...before.decision,action:'WAIT'}},after));
 assert.throws(()=>verifyTransition({...before,decision:{...before.decision,attempt:0}},after));
});
