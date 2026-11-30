// Per-slot choices with strict public envelope and private ordered key.
import {blankCount} from './multi-blank-contract.mjs';
import {validateStructuredItems} from './structured-contract.mjs';

const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const idPattern=/^[a-z0-9][a-z0-9-]{1,79}$/;

export function parseClozeChoice(v){
  if(!exact(v,['id','version','type','prompt','options','slots'])||
     typeof v.id!=='string'||!idPattern.test(v.id)||
     !Number.isInteger(v.version)||v.version<1||v.version>2147483647||
     v.type!=='cloze-choice'||typeof v.prompt!=='string'||!v.prompt.trim()||v.prompt.length>1000||
     !Array.isArray(v.options)||v.options.length!==0||!Array.isArray(v.slots)){
    throw new TypeError('invalid cloze choice envelope');
  }
  const count=blankCount(v.prompt);
  if(count<2||count>4||v.slots.length!==count)throw new TypeError('invalid slot count');
  const slots=v.slots.map(slot=>{
    validateStructuredItems(slot);
    return Object.freeze(slot.map(o=>Object.freeze({id:o.id,label:o.label.trim()})));
  });
  return Object.freeze({...v,prompt:v.prompt.trim(),options:Object.freeze([]),slots:Object.freeze(slots)});
}

function validateSelections(e,value){
  if(!Array.isArray(value)||value.length!==e.slots.length)throw new TypeError('invalid slot vector');
  for(let i=0;i<e.slots.length;i++){
    if(typeof value[i]!=='string'||!e.slots[i].some(o=>o.id===value[i]))throw new TypeError('invalid slot option');
  }
  return value;
}

// Ordered slot-local IDs, not a global option set. Same ID may occur in different slots.
// No partial credit, semantic judgement, or public answer key.
export function validateClozeChoiceKey(publicExercise,privateKey){
  const e=parseClozeChoice(publicExercise);
  if(!exact(privateKey,['exerciseId','version','type','correctSlots'])||
     privateKey.exerciseId!==e.id||privateKey.version!==e.version||privateKey.type!==e.type){
    throw new TypeError('invalid cloze choice key binding');
  }
  return validateSelections(e,privateKey.correctSlots);
}
export function scoreClozeChoice(publicExercise,privateKey,response){
  const e=parseClozeChoice(publicExercise);
  const expected=validateClozeChoiceKey(e,privateKey);
  if(typeof response!=='string'||!response.trim()||response.length>500)throw new TypeError('invalid response');
  let actual;
  try{actual=JSON.parse(response)}catch{throw new TypeError('invalid cloze choice JSON')}
  validateSelections(e,actual);
  return Object.freeze({correct:expected.every((id,i)=>id===actual[i]),modelVersion:'deterministic-v1'});
}
