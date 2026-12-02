import test from 'node:test';
import assert from 'node:assert/strict';
import {validateState} from '../automation/controller.mjs';
import {verifyTransition} from '../automation/event-controller.mjs';
const state={schemaVersion:1,repository:'hoanglongqnam/smart-english-ai',branch:'feat/learning-slice-batch-01',pullRequest:6,batch:'01',mode:'lab-only',maxFixes:3,completed:[],active:{id:'a',status:'candidate',fixes:0},queue:[],hold:null};
test('only approved batch identifiers validate and automated repair cannot cross batch boundary',()=>{validateState({...state,batch:'02'});validateState({...state,batch:'03'});assert.throws(()=>validateState({...state,batch:'04'}));const head='a'.repeat(40);const before={head,state,decision:{action:'FIX',head,ciRunId:42,attempt:1,step:'a'}};const after={head:'b'.repeat(40),state:{...state,batch:'02',active:{...state.active,fixes:1}}};assert.throws(()=>verifyTransition(before,after));});
