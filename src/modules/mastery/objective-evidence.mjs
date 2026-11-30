// Phase 05A: pure, recomputable objective evidence summary. No learner-facing claims.
// Only a trusted server-side, owner-bound projection may supply these rows.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validId=x=>typeof x==='string'&&uuid.test(x);
const supports=new Set(['independent','hinted','assisted']);
const fields=['attemptId','learnerId','objectiveId','exerciseVersionId','support','correct'];
export const MAX_EVIDENCE_ROWS=10000;
export function summarizeObjectiveEvidence(rows,{learnerId,objectiveId}={}){
 if(!validId(learnerId)||!validId(objectiveId)||!Array.isArray(rows)||rows.length>MAX_EVIDENCE_ROWS)throw new TypeError('invalid evidence scope or batch');
 const seen=new Map(),exercises=new Map();
 const counts={independent:0,hinted:0,assisted:0,independentCorrect:0,independentIncorrect:0};
 for(const r of rows){
  if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==fields.length||!fields.every(k=>Object.hasOwn(r,k))||!validId(r.attemptId)||!validId(r.exerciseVersionId)||r.learnerId!==learnerId||r.objectiveId!==objectiveId||!supports.has(r.support)||typeof r.correct!=='boolean')throw new TypeError('invalid or out-of-scope evidence');
  const key=JSON.stringify(fields.map(k=>r[k]));
  if(seen.has(r.attemptId)){if(seen.get(r.attemptId)!==key)throw new Error('conflicting immutable attempt evidence');continue;}
  seen.set(r.attemptId,key);
  counts[r.support]++;
  if(r.support!=='independent')continue;
  counts[r.correct?'independentCorrect':'independentIncorrect']++;
  const flags=exercises.get(r.exerciseVersionId)??{correct:false,incorrect:false};
  flags[r.correct?'correct':'incorrect']=true;
  exercises.set(r.exerciseVersionId,flags);
 }
 const coverage={distinctExerciseVersions:exercises.size,correctOnly:0,incorrectOnly:0,mixed:0};
 for(const f of exercises.values())coverage[f.correct&&f.incorrect?'mixed':f.correct?'correctOnly':'incorrectOnly']++;
 // Different versions are not proof of concept coverage, independent transfer or mastery.
 return {model:'objective-evidence-v1',objectiveId,uniqueAttempts:seen.size,counts,coverage,mastery:'unknown',transfer:'unknown',status:seen.size===0?'no-evidence':counts.independent===0?'supported-evidence-only':'independent-practice-evidence'};
}
