import test from 'node:test';
import assert from 'node:assert/strict';
import {parseExercise} from '../src/modules/exercises/renderer-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
import {diagnose} from '../src/modules/exercises/diagnostic-core.mjs';
import {structuredKeyField} from '../src/modules/exercises/structured-contract.mjs';
const e={id:'gapped-demo',version:1,type:'gapped-text',prompt:'Lan saw clouds. ___ It began raining. ___ She stayed dry.',options:[{id:'item-a',label:'The sky grew dark.'},{id:'item-b',label:'She took an umbrella.'},{id:'item-c',label:'The book was red.'}]};
const k={exerciseId:e.id,version:1,type:e.type,correctGaps:['item-a','item-b']};
const score=(ids,ex=e,key=k)=>scoreExercise(ex,key,JSON.stringify(ids)).correct;
test('gapped text scores ordered unique subset and leaves distractors unused',()=>{
 assert.equal(structuredKeyField(e.type),'correctGaps');
 assert.equal(score(['item-a','item-b']),true);
 assert.equal(score(['item-b','item-a']),false);
 assert.equal(score(['item-a','item-c']),false);
});
test('gapped text refuses malformed, reused, unknown and incomplete responses',()=>{
 for(const ids of [[],['item-a'],['item-a','item-a'],['item-a','unknown'],['item-a','item-b','item-c'],['item-a',null],{}])assert.throws(()=>score(ids),TypeError);
 assert.throws(()=>scoreExercise(e,k,'not JSON'),TypeError);
});
test('gapped text requires 2–4 markers and at least one distractor',()=>{
 for(const ex of [{...e,prompt:'One ___ only.'},{...e,prompt:'____ and ___'},{...e,prompt:'___ ___ ___ ___ ___'},{...e,options:e.options.slice(0,2)},{...e,prompt:'___ ___ ___ ___',options:e.options}])assert.throws(()=>parseExercise(ex));
});
test('gapped text rejects leaked keys, extra fields and malformed option lists',()=>{
 for(const ex of [{...e,correctGaps:k.correctGaps},{...e,answerKey:k},{...e,options:[e.options[0],e.options[0],e.options[2]]},{...e,options:[{...e.options[0],correct:true},...e.options.slice(1)]}])assert.throws(()=>parseExercise(ex));
 assert.ok(Object.isFrozen(parseExercise(e).options));
});
test('gapped text private key is strictly version and exercise bound',()=>{
 for(const key of [{...k,version:2},{...k,exerciseId:'another-demo'},{...k,type:'sentence-order'},{...k,correctGaps:['item-a','item-a']},{...k,correctGaps:['item-a']},{...k,extra:true}])assert.throws(()=>score(['item-a','item-b'],e,key));
});
test('gapped text records mismatch without claiming proficiency',()=>{
 assert.equal(diagnose({type:e.type,correct:false,support:'independent'}).proficiencyClaim,null);
 assert.equal(diagnose({type:e.type,correct:false,support:'independent'}).requiresReview,true);
});
