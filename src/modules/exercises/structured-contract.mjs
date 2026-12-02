// Structured interactions use JSON arrays of option IDs, not delimiter-based answers.
// Matching arrays are indexed by the immutable leftItems order.
import {blankCount} from './multi-blank-contract.mjs';
export const STRUCTURED_TYPES=Object.freeze(['multiple-answer','sentence-order','matching','gapped-text']);
export function isStructured(type){return STRUCTURED_TYPES.includes(type)}
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function validateStructuredItems(items){
 if(!Array.isArray(items)||items.length<2||items.length>6)throw new TypeError('invalid item count');
 const seen=new Set();
 for(const o of items){
  if(!exact(o,['id','label'])||typeof o.id!=='string'||!/^[a-z0-9][a-z0-9-]{1,23}$/.test(o.id)||typeof o.label!=='string'||!o.label.trim()||o.label.length>300||seen.has(o.id))throw new TypeError('invalid structured item');
  seen.add(o.id);
 }
}
export function gappedTextCount(exercise){
 const count=blankCount(exercise.prompt);
 if(count<2||count>4||exercise.options.length<=count)throw new TypeError('two to four gaps and at least one distractor required');
 return count;
}
export function validateVector(exercise,value){
 if(!Array.isArray(value)||value.length<1||value.length>exercise.options.length||value.some(x=>typeof x!=='string'||!exercise.options.some(o=>o.id===x))||new Set(value).size!==value.length)throw new TypeError('invalid structured response');
 if(exercise.type==='gapped-text'){
  if(value.length!==gappedTextCount(exercise))throw new TypeError('incomplete gap vector');
 }else if(exercise.type!=='multiple-answer'&&value.length!==exercise.options.length)throw new TypeError('incomplete permutation');
 return value;
}
export function structuredKeyField(type){
 if(type==='multiple-answer')return 'correctOptionIds';
 if(type==='sentence-order')return 'correctOrder';
 if(type==='matching')return 'correctMatches';
 if(type==='gapped-text')return 'correctGaps';
 throw new TypeError('unknown structured type');
}
export function scoreStructured(exercise,key,response){
 const field=structuredKeyField(exercise.type);
 if(!exact(key,['exerciseId','version','type',field]))throw new TypeError('invalid structured key');
 const expected=validateVector(exercise,key[field]);
 let actual;try{actual=JSON.parse(response)}catch{throw new TypeError('invalid structured JSON')}
 validateVector(exercise,actual);
 if(exercise.type==='multiple-answer')return actual.length===expected.length&&expected.every(x=>actual.includes(x));
 return expected.every((x,i)=>actual[i]===x);
}
