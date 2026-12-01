import test from 'node:test';
import assert from 'node:assert/strict';
import {topics,nextPractice,clampPosition,isDrag} from '../src/modules/mascot/dialogue.mjs';
test('scripted roleplay completes without claiming AI evaluation or awarding points',()=>{
 for(const [topic,entry] of Object.entries(topics)){
  assert.equal(entry.turns.length,3);
  for(let i=0;i<3;i++){
   const result=nextPractice(topic,i,'I like English.');
   assert.equal(result.mode,'scripted'); assert.equal(result.nextTurn,i+1); assert.equal(result.finished,i===2);
   assert.equal(Object.hasOwn(result,'score'),false); assert.equal(Object.hasOwn(result,'feedback'),false);
   if(i<2)assert.ok(result.reply.endsWith(entry.turns[i+1].question));
  }
 }
});
test('invalid, empty, oversized and prototype keys are rejected',()=>{
 for(const topic of ['invalid','__proto__','constructor'])assert.throws(()=>nextPractice(topic,0,'Hi'),RangeError);
 for(const turn of [-1,3,0.5])assert.throws(()=>nextPractice('school',turn,'Hi'),RangeError);
 for(const answer of ['', '  ',null,'a'.repeat(281)])assert.throws(()=>nextPractice('school',0,answer),RangeError);
});
test('drag threshold and viewport clamp',()=>{
 assert.equal(isDrag(3,3),false); assert.equal(isDrag(6,0),true);
 assert.deepEqual(clampPosition(-100,-80,112,150,320,568),{x:8,y:8});
 assert.deepEqual(clampPosition(999,999,112,150,320,568),{x:200,y:410});
 assert.deepEqual(clampPosition(99,99,350,600,320,568),{x:8,y:8});
});
