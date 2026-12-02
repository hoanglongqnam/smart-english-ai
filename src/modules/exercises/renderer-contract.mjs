import {parseClozeChoice} from './cloze-choice-contract.mjs';
import {validateMultiBlank} from './multi-blank-contract.mjs';
import {STRUCTURED_TYPES,isStructured,validateStructuredItems,gappedTextCount} from './structured-contract.mjs';
import {validateTaskKind} from './task-kinds.mjs';
// Phase 03 draft: learner-visible exercise envelope. Never contains the answer key.
export const EXERCISE_TYPES=Object.freeze(['single-choice','short-answer','multi-blank','cloze-choice',...STRUCTURED_TYPES]);
const code=/^[a-z0-9][a-z0-9-]{1,79}$/;
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
function exact(v,keys){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));}
export function parseExercise(v){
 if(v?.type==='cloze-choice')return parseClozeChoice(v);
 if(!exact(v,['id','version','type','prompt','options',...(v&&Object.hasOwn(v,'taskKind')?['taskKind']:[]),...(v?.type==='matching'?['leftItems']:[])])||typeof v.id!=='string'||!code.test(v.id)||!Number.isInteger(v.version)||v.version<1||v.version>2147483647||!EXERCISE_TYPES.includes(v.type)||!text(v.prompt,1000)||!Array.isArray(v.options))throw new TypeError('invalid exercise');
 if(v.type==='single-choice'){
  if(v.options.length<2||v.options.length>6)throw new TypeError('option count');
  const seen=new Set();
  for(const o of v.options){
   if(!exact(o,['id','label'])||typeof o.id!=='string'||!code.test(o.id)||!text(o.label,300)||seen.has(o.id))throw new TypeError('invalid option');
   seen.add(o.id);
  }
 }else if(isStructured(v.type)){
  validateStructuredItems(v.options);
  if(v.type==='gapped-text')gappedTextCount(v);
  if(v.type==='matching'){validateStructuredItems(v.leftItems);if(v.leftItems.length!==v.options.length)throw new TypeError('mismatched pairs')}
 }else if(v.type==='multi-blank'){validateMultiBlank(v)}else if(v.options.length!==0)throw new TypeError('unexpected options');
 validateTaskKind(v);
 const freezeItems=items=>Object.freeze(items.map(o=>Object.freeze({id:o.id,label:o.label.trim()})));
 return Object.freeze({...v,prompt:v.prompt.trim(),options:freezeItems(v.options),...(v.type==='matching'?{leftItems:freezeItems(v.leftItems)}:{})});
}
