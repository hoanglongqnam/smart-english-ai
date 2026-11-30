import test from 'node:test';
import assert from 'node:assert/strict';
import {parseClozeChoice,scoreClozeChoice} from '../src/modules/exercises/cloze-choice-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
import {diagnose} from '../src/modules/exercises/diagnostic-core.mjs';
import {parseExercise} from '../src/modules/exercises/renderer-contract.mjs';

const item=(id,label)=>({id,label});
const exercise={id:'cloze-choice-demo',version:1,type:'cloze-choice',prompt:'Walk ___ the bridge and turn ___.',options:[],slots:[[item('across','Across'),item('under','Under')],[item('left','Left'),item('right','Right')]]};
const key={exerciseId:exercise.id,version:1,type:exercise.type,correctSlots:['across','left']};
const score=(ids,e=exercise,k=key)=>scoreClozeChoice(e,k,JSON.stringify(ids));

test('cloze choice scores the complete ordered vector without partial credit',()=>{
  assert.deepEqual(score(['across','left']),{correct:true,modelVersion:'deterministic-v1'});
  assert.equal(score(['across','right']).correct,false);
  assert.equal(score(['under','left']).correct,false);
});
test('slot membership is local rather than global',()=>{
  for(const ids of [['left','across'],['across','under'],['unknown','left']])assert.throws(()=>score(ids));
  const e={...exercise,slots:[[item('aa','A'),item('bb','B')],[item('aa','C'),item('bb','D')]]};
  assert.equal(score(['aa','aa'],e,{...key,correctSlots:['aa','aa']}).correct,true);
});
test('reject malformed and incomplete responses',()=>{
  for(const response of ['','null','{}','[]','["across"]','["across","left","extra"]','["across",null]','not JSON',' '.repeat(501)])assert.throws(()=>scoreClozeChoice(exercise,key,response));
  assert.throws(()=>scoreClozeChoice(exercise,key,123));
});
test('private key must bind exact version, identity, type and valid per-slot choices',()=>{
  for(const k of [{...key,version:2},{...key,exerciseId:'other-id'},{...key,type:'short-answer'},{...key,correctSlots:['left','across']},{...key,correctSlots:['across']},{...key,extra:true}])assert.throws(()=>score(['across','left'],exercise,k));
});
test('strict public envelope and marker count',()=>{
  for(const e of [{...exercise,answerKey:key},{...exercise,correctSlots:key.correctSlots},{...exercise,prompt:'Only ___ once.'},{...exercise,prompt:'____ and ___'},{...exercise,slots:[exercise.slots[0]]},{...exercise,options:exercise.slots[0]},{...exercise,version:0}])assert.throws(()=>parseClozeChoice(e));
});
test('reject duplicate IDs within a slot and invalid option shapes',()=>{
  for(const slot of [[item('aa','A'),item('aa','B')],[item('aa','A')],[item('A','A'),item('bb','B')],[item('aa',' '),item('bb','B')],[{...item('aa','A'),correct:true},item('bb','B')]])assert.throws(()=>parseClozeChoice({...exercise,slots:[slot,exercise.slots[1]]}));
});
test('parsed options are deeply immutable and disconnected from caller',()=>{
  const e=structuredClone(exercise);
  const p=parseClozeChoice(e);
  e.slots[0][0].label='changed';
  assert.equal(p.slots[0][0].label,'Across');
  assert.throws(()=>p.slots[0][0].label='mutated');
  assert.throws(()=>p.slots.push([]));
});
test('integrated renderer, scorer and diagnostics share the cloze contract',()=>{
  assert.deepEqual(parseExercise(exercise),parseClozeChoice(exercise));
  assert.equal(scoreExercise(exercise,key,'["across","left"]').correct,true);
  assert.equal(scoreExercise(exercise,key,'["under","left"]').correct,false);
  assert.throws(()=>scoreExercise(exercise,key,'["left","across"]'));
  assert.equal(diagnose({type:exercise.type,correct:false,support:'independent'}).proficiencyClaim,null);
});
