import {EXERCISE_TYPES} from './renderer-contract.mjs';
// Phase 03 independent diagnostic registry: no answer key, no unverified grammar claims.
export function diagnose({type,correct,support}){
 if(!EXERCISE_TYPES.includes(type)||typeof correct!=='boolean'||!['independent','hinted','assisted'].includes(support))throw new TypeError('invalid evidence');
 return Object.freeze({kind:correct?'correct':'response_mismatch',support,requiresReview:!correct,proficiencyClaim:null});
}
