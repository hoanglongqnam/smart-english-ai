import test from 'node:test';
import assert from 'node:assert/strict';
import {TASK_KINDS} from '../src/modules/exercises/task-kinds.mjs';
import {parseExercise} from '../src/modules/exercises/renderer-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
import {diagnose} from '../src/modules/exercises/diagnostic-core.mjs';
const choice={id:'sample-exercise',version:1,type:'single-choice',prompt:'Select an option.',options:[{id:'option-a',label:'A'},{id:'option-b',label:'B'}]};
const short={...choice,type:'short-answer',prompt:'Complete: Go ___.',options:[]};
for(const [taskKind,config] of Object.entries(TASK_KINDS)){
 test('variant '+taskKind+' retains the canonical scorer and safe envelope',()=>{
  const exercise={...(config.interaction==='single-choice'?choice:short),taskKind,...(taskKind==='true-false'?{options:[{id:'true',label:'True'},{id:'false',label:'False'}]}:{})};
  assert.equal(parseExercise(exercise).taskKind,taskKind);
  const response=exercise.type==='single-choice'?exercise.options[0].id:'straight';
  const key={exerciseId:exercise.id,version:1,type:exercise.type,...(exercise.type==='single-choice'?{correctOptionId:response}:{acceptedAnswers:[response]})};
  assert.equal(scoreExercise(exercise,key,response).correct,true);
  assert.equal(scoreExercise(exercise,key,exercise.type==='single-choice'?exercise.options[1].id:'wrong').correct,false);
  assert.equal(diagnose({type:exercise.type,correct:false,support:'independent'}).proficiencyClaim,null);
  assert.throws(()=>parseExercise({...exercise,answerKey:key}));
 });
}
test('reject unknown, mismatched or malformed pedagogical variants',()=>{
 for(const e of [{...choice,taskKind:'unreviewed'},{...choice,taskKind:'word-form'},{...choice,taskKind:'true-false'},{...short,taskKind:'fill-in-blank',prompt:'No blank'},{...short,taskKind:'fill-in-blank',prompt:'___ and ___'},{...short,taskKind:'fill-in-blank',prompt:'____'},{...short,taskKind:null}])assert.throws(()=>parseExercise(e));
});
test('legacy envelopes remain unchanged and six options supported',()=>{
 assert.deepEqual(parseExercise(choice),choice);
 const e={...choice,options:Array.from({length:6},(_,i)=>({id:'option-'+i,label:String(i)}))};
 assert.equal(scoreExercise(e,{exerciseId:e.id,version:1,type:e.type,correctOptionId:'option-5'},'option-5').correct,true);
});
