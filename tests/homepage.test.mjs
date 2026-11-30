import test from 'node:test';
import assert from 'node:assert/strict';
import { grammarDemo, evaluateDemoAnswer } from '../src/modules/home/grammar-demo.mjs';

test('public grammar demo uses three distinct newly authored questions',()=>{
  assert.equal(grammarDemo.length,3);
  assert.equal(new Set(grammarDemo.map(q=>q.id)).size,3);
  for(const q of grammarDemo){
    assert.equal(q.choices.length,3);
    assert.equal(new Set(q.choices).size,3);
    assert.ok(q.answer>=0&&q.answer<q.choices.length);
    assert.ok(q.explanation.length>10);
    q.choices.forEach((_,index)=>{
      const result=evaluateDemoAnswer(q.id,index);
      assert.equal(result.correct,index===q.answer);
      assert.equal(result.answer,q.answer);
      assert.equal(result.explanation,q.explanation);
    });
  }
});
test('public demo rejects unknown questions and invalid choices',()=>{
  assert.throws(()=>evaluateDemoAnswer('unknown',0),RangeError);
  for(const index of [-1,3,1.5,NaN,'1',null])assert.throws(()=>evaluateDemoAnswer(grammarDemo[0].id,index),RangeError);
});
