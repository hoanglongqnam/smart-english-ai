import test from 'node:test';
import assert from 'node:assert/strict';
import {parseExercise} from '../src/modules/exercises/renderer-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
import {diagnose} from '../src/modules/exercises/diagnostic-core.mjs';
const e={id:'open-cloze-demo',version:1,type:'multi-blank',taskKind:'open-cloze',prompt:'Go ___ and turn ___.',options:[]};
const k={exerciseId:e.id,version:1,type:e.type,acceptedSlots:[['straight','ahead'],['left']]};
test('multi-blank uses per-slot reviewed alternatives and order',()=>{
 assert.equal(scoreExercise(e,k,'[" AHEAD ","Left"]').correct,true);
 assert.equal(scoreExercise(e,k,'["left","straight"]').correct,false);
 assert.equal(scoreExercise(e,k,'["straight","right"]').correct,false);
 assert.equal(diagnose({type:e.type,correct:false,support:'independent'}).proficiencyClaim,null);
});
test('multi-blank rejects malformed envelope, key and response',()=>{
 for(const prompt of ['one ___','no marker','____ and ___','___ ___ ___ ___ ___'])assert.throws(()=>parseExercise({...e,prompt}));
 for(const response of ['{}','[]','["straight"]','["straight","left","extra"]','["straight",null]','["","left"]',JSON.stringify(['x'.repeat(61),'left'])])assert.throws(()=>scoreExercise(e,k,response));
 for(const key of [{...k,version:2},{...k,acceptedSlots:[['straight']]},{...k,acceptedSlots:[[],['left']]},{...k,extra:true}])assert.throws(()=>scoreExercise(e,key,'["straight","left"]'));
 assert.throws(()=>parseExercise({...e,acceptedSlots:k.acceptedSlots}));
});
for(const taskKind of ['sentence-transformation','sentence-combining','proofreading','trios']){
 test(taskKind+' reuses exact reviewed text scoring',()=>{
  const x={id:'text-demo',version:1,type:'short-answer',taskKind,prompt:taskKind==='trios'?'___ one. ___ two. ___ three.':'Rewrite the sentence.',options:[]};
  const y={exerciseId:x.id,version:1,type:x.type,acceptedAnswers:['go']};
  assert.equal(parseExercise(x).taskKind,taskKind);
  assert.equal(scoreExercise(x,y,'GO').correct,true);
  assert.equal(scoreExercise(x,y,'stop').correct,false);
  if(taskKind==='trios')assert.throws(()=>parseExercise({...x,prompt:'___ ___'}));
 });
}
