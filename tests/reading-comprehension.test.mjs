import test from 'node:test';
import assert from 'node:assert/strict';
import {parseExercise} from '../src/modules/exercises/renderer-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
const exercise={id:'reading-route',version:1,type:'single-choice',taskKind:'reading-comprehension',prompt:'Where should you wait?',options:[{id:'option-a',label:'At the gate'},{id:'option-b',label:'At the bridge'}]};
const key={exerciseId:exercise.id,version:1,type:exercise.type,correctOptionId:'option-a'};
test('original reading question uses existing deterministic choice scorer',()=>{
 assert.equal(parseExercise(exercise).taskKind,'reading-comprehension');
 assert.equal(scoreExercise(exercise,key,'option-a').correct,true);
 assert.equal(scoreExercise(exercise,key,'option-b').correct,false);
});
test('reading envelope cannot override publication body or embed a key',()=>{
 for(const patch of [{passage:'Wait at the gate.'},{answerKey:key},{type:'short-answer',options:[]}])assert.throws(()=>parseExercise({...exercise,...patch}));
});
