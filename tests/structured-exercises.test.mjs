import test from 'node:test';
import assert from 'node:assert/strict';
import {parseExercise} from '../src/modules/exercises/renderer-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
import {diagnose} from '../src/modules/exercises/diagnostic-core.mjs';
import {structuredKeyField} from '../src/modules/exercises/structured-contract.mjs';
const options=['item-a','item-b','item-c'].map((id,i)=>({id,label:String(i)}));
const leftItems=options.map((o,i)=>({id:'left-'+i,label:'Left '+i}));
function fixture(type){const e={id:'structured-demo',version:1,type,prompt:'Complete the task.',options,...(type==='matching'?{leftItems}:{})};const values=type==='multiple-answer'?['item-a','item-c']:['item-c','item-a','item-b'];return {e,values,k:{exerciseId:e.id,version:1,type,[structuredKeyField(type)]:values}}}
for(const type of ['multiple-answer','sentence-order','matching']){
 test(type+' checks key, response IDs, duplicate and completeness',()=>{
  const {e,values,k}=fixture(type);
  assert.equal(parseExercise(e).type,type);
  assert.equal(scoreExercise(e,k,JSON.stringify(values)).correct,true);
  assert.equal(scoreExercise(e,k,JSON.stringify([...values].reverse())).correct,type==='multiple-answer');
  for(const bad of ['not JSON','{}','[]','["item-a","item-a"]','["unknown"]',JSON.stringify([null])])assert.throws(()=>scoreExercise(e,k,bad),TypeError);
  assert.throws(()=>scoreExercise(e,{...k,version:2},JSON.stringify(values)));
  assert.throws(()=>scoreExercise(e,{...k,extra:true},JSON.stringify(values)));
  assert.throws(()=>scoreExercise(e,{...k,[structuredKeyField(type)]:['unknown']},JSON.stringify(values)));
  assert.throws(()=>parseExercise({...e,answerKey:k}));
  if(type!=='multiple-answer')assert.throws(()=>scoreExercise(e,k,'["item-a"]'));
  assert.equal(diagnose({type,correct:false,support:'independent'}).proficiencyClaim,null);
 });
}
test('matching requires equal counts, unique left IDs, and no extra envelope fields',()=>{
 const {e}=fixture('matching');
 assert.throws(()=>parseExercise({...e,leftItems:leftItems.slice(0,2)}));
 assert.throws(()=>parseExercise({...e,leftItems:[leftItems[0],leftItems[0],leftItems[2]]}));
 assert.throws(()=>parseExercise({...e,type:'sentence-order'}));
 assert.throws(()=>parseExercise({...e,options:[{...options[0],id:'a'.repeat(25)},...options.slice(1)]}));
 assert.throws(()=>parseExercise({...e,taskKind:'word-form'}));
});
