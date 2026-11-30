import {scoreClozeChoice} from './cloze-choice-contract.mjs';
import {scoreMultiBlank} from './multi-blank-contract.mjs';
import {isStructured,scoreStructured} from './structured-contract.mjs';
// Pure server scoring candidate; do not import into client components.
// Actual assessment persistence, private answer-key storage and authorization are later gates.
import {parseExercise} from './renderer-contract.mjs';
const normalize=v=>v.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
export const SCORING_MODEL='deterministic-v1';
export function scoreExercise(publicExercise,privateKey,response){
 const e=parseExercise(publicExercise);
 if(!privateKey||privateKey.exerciseId!==e.id||privateKey.version!==e.version||privateKey.type!==e.type)throw new TypeError('key mismatch');
 if(typeof response!=='string'||response.length>500||!response.trim())throw new TypeError('invalid response');
 let correct=false;
 if(e.type==='single-choice'){
  if(!e.options.some(o=>o.id===privateKey.correctOptionId)||!e.options.some(o=>o.id===response))throw new TypeError('invalid choice');
  correct=response===privateKey.correctOptionId;
 }else if(e.type==='cloze-choice'){
  return scoreClozeChoice(e,privateKey,response);
 }else if(e.type==='multi-blank'){
  correct=scoreMultiBlank(e,privateKey,response,normalize);
 }else if(isStructured(e.type)){
  correct=scoreStructured(e,privateKey,response);
 }else{
  const accepted=privateKey.acceptedAnswers;
  if(!Array.isArray(accepted)||accepted.length<1||accepted.length>16||accepted.some(x=>typeof x!=='string'||!x.trim()||x.length>500))throw new TypeError('invalid answer key');
  correct=accepted.some(x=>normalize(x)===normalize(response));
 }
 return Object.freeze({correct,modelVersion:SCORING_MODEL});
}
