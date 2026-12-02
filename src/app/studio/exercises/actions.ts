'use server';
import {redirect} from 'next/navigation';
import {studioEnabled,studioErrorCode,executeExerciseStudioCommand} from '@/modules/studio/server';
import {parseExercise} from '@/modules/exercises/renderer-contract.mjs';
import {validateClozeChoiceKey} from '@/modules/exercises/cloze-choice-contract.mjs';
import {validateSlotKey} from '@/modules/exercises/multi-blank-contract.mjs';
import {isStructured,structuredKeyField,validateVector} from '@/modules/exercises/structured-contract.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const code=/^[a-z0-9][a-z0-9-]{1,79}$/;
function fields(form:FormData,keys:string[]){
 const allowed=new Set(['operation',...keys]);
 for(const k of form.keys())if(!k.startsWith('$ACTION_')&&!allowed.has(k))throw new TypeError('invalid form');
 const values:Record<string,string>={};
 for(const k of allowed){const v=form.getAll(k);if(v.length!==1||typeof v[0]!=='string')throw new TypeError('invalid field');values[k]=v[0]}
 return values;
}
function version(s:string){const n=Number(s);if(!/^[1-9][0-9]{0,9}$/.test(s)||!Number.isInteger(n)||n>2147483647)throw new TypeError('invalid version');return n}
export async function exerciseAction(form:FormData){
 if(!studioEnabled())redirect('/today');
 let status='ok';
 try{
  const op=form.get('operation');
  if(op==='choice'||op==='short'||op==='boolean'){
   const v=fields(form,['publicationId','code','version','prompt',...(op==='choice'?['taskKind','optionA','optionB','optionC','optionD','optionE','optionF','correct']:op==='boolean'?['correct']:['taskKind','answers'])]);
   if(!uuid.test(v.publicationId)||!code.test(v.code))throw new TypeError('invalid binding');
   const type=op==='short'?'short-answer':'single-choice';
   const options=op==='boolean'?[{id:'true',label:'True'},{id:'false',label:'False'}]:op==='choice'?['A','B','C','D','E','F'].map(letter=>({id:'option-'+letter.toLowerCase(),label:v['option'+letter]})).filter(o=>o.label.trim()):[];
   const taskKind=op==='boolean'?'true-false':v.taskKind;
   const exercise=parseExercise({id:v.code,version:version(v.version),type,prompt:v.prompt,options,...(taskKind?{taskKind}:{})});
   const answerKey=op!=='short'?{exerciseId:exercise.id,version:exercise.version,type,correctOptionId:v.correct}:{exerciseId:exercise.id,version:exercise.version,type,acceptedAnswers:v.answers.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)};
   await executeExerciseStudioCommand({action:'submit',publicationId:v.publicationId,exercise,answerKey});
  }else if(op==='cloze-choice'){
   const v=fields(form,['publicationId','code','version','prompt','choices1','choices2','choices3','choices4','solution']);
   if(!uuid.test(v.publicationId)||!code.test(v.code))throw new TypeError('invalid binding');
   const count=v.prompt.split('___').length-1;
   if(count<2||count>4)throw new TypeError('invalid slot count');
   const rows=[v.choices1,v.choices2,v.choices3,v.choices4];
   if(rows.slice(count).some(x=>x.trim()))throw new TypeError('extra slot options');
   const slots=rows.slice(0,count).map(row=>row.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((label,i)=>({id:'item-'+(i+1),label})));
   const exercise=parseExercise({id:v.code,version:version(v.version),type:op,prompt:v.prompt,options:[],slots});
   if(!/^\s*[1-6](?:\s+[1-6])*\s*$/.test(v.solution))throw new TypeError('invalid indices');
   const answerKey={exerciseId:exercise.id,version:exercise.version,type:op,correctSlots:v.solution.trim().split(/\s+/).map(x=>'item-'+x)};
   validateClozeChoiceKey(exercise,answerKey);
   await executeExerciseStudioCommand({action:'submit',publicationId:v.publicationId,exercise,answerKey});
  }else if(op==='multi-blank'){
   const v=fields(form,['publicationId','code','version','prompt','taskKind','slot1','slot2','slot3','slot4']);
   if(!uuid.test(v.publicationId)||!code.test(v.code))throw new TypeError('invalid binding');
   const exercise=parseExercise({id:v.code,version:version(v.version),type:op,prompt:v.prompt,options:[],...(v.taskKind?{taskKind:v.taskKind}:{})});
   const rows=[v.slot1,v.slot2,v.slot3,v.slot4];
   const count=exercise.prompt.split('___').length-1;
   if(rows.slice(count).some(x=>x.trim()))throw new TypeError('extra slot key');
   const acceptedSlots=rows.slice(0,count).map(row=>row.split(/\r?\n/).map(x=>x.trim()).filter(Boolean));
   const answerKey={exerciseId:exercise.id,version:exercise.version,type:op,acceptedSlots};
   validateSlotKey(exercise,answerKey);
   await executeExerciseStudioCommand({action:'submit',publicationId:v.publicationId,exercise,answerKey});
  }else if(isStructured(op)){
   const v=fields(form,['publicationId','code','version','prompt','items','solution',...(op==='matching'?['leftItems']:[])]);
   if(!uuid.test(v.publicationId)||!code.test(v.code))throw new TypeError('invalid binding');
   const lines=(value:string,prefix:string)=>value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((label,i)=>({id:prefix+'-'+(i+1),label}));
   const options=lines(v.items,'item');
   const exercise=parseExercise({id:v.code,version:version(v.version),type:op,prompt:v.prompt,options,...(op==='matching'?{leftItems:lines(v.leftItems,'left')}:{})});
   if(!/^\s*[1-6](?:\s+[1-6])*\s*$/.test(v.solution))throw new TypeError('invalid indices');
   const vector=validateVector(exercise,v.solution.trim().split(/\s+/).map(x=>'item-'+x));
   const answerKey={exerciseId:exercise.id,version:exercise.version,type:op,[structuredKeyField(op)]:vector};
   await executeExerciseStudioCommand({action:'submit',publicationId:v.publicationId,exercise,answerKey});
  }else if(op==='review'||op==='retire'){
   const v=fields(form,op==='review'?['exerciseId','decision','note']:['exerciseId','note']);
   if(!uuid.test(v.exerciseId)||!v.note.trim()||v.note.length>1000)throw new TypeError('invalid review');
   await executeExerciseStudioCommand({action:op,exerciseId:v.exerciseId,note:v.note.trim(),...(op==='review'?{decision:v.decision}:{})});
  }else if(op==='mission'){
   const v=fields(form,['code','version','title','step1','step2','step3','step4']);
   const steps=[v.step1,v.step2,v.step3,v.step4];const exerciseIds=steps.filter(Boolean);
   if(!code.test(v.code)||!v.title.trim()||v.title.length>200||!exerciseIds.length||exerciseIds.some(x=>!uuid.test(x))||new Set(exerciseIds).size!==exerciseIds.length||steps.slice(0,exerciseIds.length).some(x=>!x))throw new TypeError('invalid mission');
   await executeExerciseStudioCommand({action:'mission',code:v.code,version:version(v.version),title:v.title.trim(),exerciseIds});
  }else throw new TypeError('invalid action');
 }catch(e){status=studioErrorCode(e)}
 if(status==='auth')redirect('/login');
 redirect('/studio/exercises?status='+status);
}
