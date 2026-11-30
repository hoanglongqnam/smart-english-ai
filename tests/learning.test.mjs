import test from 'node:test';
import assert from 'node:assert/strict';
import {CEFR_LEVELS,validateEvidence,unassessed} from '../src/contracts/learning.mjs';
const e={attemptId:'synthetic-1',targetId:'objective-1',cefrTarget:'A1',support:'independent',modelVersion:'draft-1'};
test('CEFR range independent of IPS',()=>assert.deepEqual(CEFR_LEVELS,['Pre-A1','A1','A2','B1','B2','C1','C2']));
test('evidence preserves support and model',()=>assert.deepEqual(validateEvidence({...e,support:'assisted'}),{...e,support:'assisted'}));
test('reject malformed evidence and injected score',()=>{for(const v of [null,[],{...e,score:100},{...e,cefrTarget:'IPS64'},{...e,support:'unknown'},{...e,targetId:''}])assert.throws(()=>validateEvidence(v),TypeError)});
test('unknown is not zero',()=>assert.deepEqual(unassessed(),{status:'insufficient_evidence',estimate:null}));
