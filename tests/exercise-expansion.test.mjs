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
  // Exhaustive interaction-specific fixtures. Keep the registry-wide test
  // fail-closed when a future interaction lacks a fixture.
  let exercise,key,response,wrong;
  const binding={exerciseId:choice.id,version:1,type:config.interaction};
  switch(config.interaction){
   case 'single-choice': {
    exercise={...choice,taskKind,...(taskKind==='true-false'?{options:[{id:'true',label:'True'},{id:'false',label:'False'}]}:{})};
    response=exercise.options[0].id;wrong=exercise.options[1].id;
    key={...binding,correctOptionId:response};
    break;
   }
   case 'short-answer': {
    exercise={...short,taskKind,...(taskKind==='trios'?{prompt:'Please ___ the door. The shop will ___ at nine. Can you ___ this file?'}:{})};
    response=taskKind==='trios'?'open':'straight';wrong='wrong';
    key={...binding,acceptedAnswers:[response]};
    break;
   }
   case 'multi-blank': {
    exercise={...short,type:'multi-blank',taskKind,prompt:'Go ___ and turn ___.'};
    response=JSON.stringify(['straight','left']);wrong=JSON.stringify(['left','straight']);
    key={...binding,acceptedSlots:[['straight','ahead'],['left']]};
    break;
   }
   default: assert.fail('Missing fixture for interaction '+config.interaction);
  }
  assert.equal(parseExercise(exercise).taskKind,taskKind);
  assert.equal(scoreExercise(exercise,key,response).correct,true);
  assert.equal(scoreExercise(exercise,key,wrong).correct,false);
  assert.equal(diagnose({type:exercise.type,correct:false,support:'independent'}).proficiencyClaim,null);
  assert.throws(()=>parseExercise({...exercise,answerKey:key}));
 });
}
test('reject unknown, mismatched or malformed pedagogical variants',()=>{
 for(const e of [{...choice,taskKind:'unreviewed'},{...choice,taskKind:'word-form'},{...choice,taskKind:'true-false'},{...short,taskKind:'fill-in-blank',prompt:'No blank'},{...short,taskKind:'fill-in-blank',prompt:'___ and ___'},{...short,taskKind:'fill-in-blank',prompt:'____'},{...short,taskKind:'trios',prompt:'Only ___ once.'},{...short,taskKind:'open-cloze'},{...short,type:'multi-blank',taskKind:'open-cloze',prompt:'Only ___ once.'},{...short,taskKind:null}])assert.throws(()=>parseExercise(e));
});
test('legacy envelopes remain unchanged and six options supported',()=>{
 assert.deepEqual(parseExercise(choice),choice);
 const e={...choice,options:Array.from({length:6},(_,i)=>({id:'option-'+i,label:String(i)}))};
 assert.equal(scoreExercise(e,{exerciseId:e.id,version:1,type:e.type,correctOptionId:'option-5'},'option-5').correct,true);
});
