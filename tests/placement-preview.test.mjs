import test from 'node:test';
import assert from 'node:assert/strict';
import {getQuestions,scorePlacement} from '../src/modules/placement/preview.mjs';
const correct=[1,2,0,0,1,2,1,0,2,1,0,2];
test('safe payload has 12 distinct items and no answer or explanation',()=>{const q=getQuestions();assert.equal(q.length,12);assert.equal(new Set(q.map(x=>x.id)).size,12);for(const x of q){assert.deepEqual(Object.keys(x).sort(),['choices','id','prompt','topic']);assert.equal(new Set(x.choices).size,3);}});
test('server scorer all correct and all wrong',()=>{const full=scorePlacement(correct);assert.equal(full.correct,12);assert.equal(full.review.length,0);assert.equal(full.breakdown.length,4);assert.ok(full.breakdown.every(x=>x.correct===3&&x.total===3));const zero=scorePlacement(correct.map(x=>(x+1)%3));assert.equal(zero.correct,0);assert.equal(zero.review.length,12);});
test('reject malformed and incomplete submissions',()=>{for(const value of [null,{},[],Array(12).fill(null),Array(12).fill(3),Array(12).fill('1'),Array(12),[...correct,1]])assert.throws(()=>scorePlacement(value));});
test('mixed responses return targeted feedback',()=>{const answers=[...correct];answers[0]=0;const result=scorePlacement(answers);assert.equal(result.correct,11);assert.equal(result.breakdown[0].correct,2);assert.equal(result.review[0].id,1);assert.equal(result.review[0].answer,'is');});
