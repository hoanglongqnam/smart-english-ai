// Phase 03 independent diagnostic registry: no answer key, no unverified grammar claims.
export function diagnose({type,correct,support}){
 if(!['single-choice','short-answer'].includes(type)||typeof correct!=='boolean'||!['independent','hinted','assisted'].includes(support))throw new TypeError('invalid evidence');
 return Object.freeze({kind:correct?'correct':'response_mismatch',support,requiresReview:!correct,proficiencyClaim:null});
}
