// Phase 07A: trusted reviewed catalog metadata and read-only skill evidence.
// Not a new scorer, vocabulary bank, review writer, publication or authority.
import {parseExercise} from '../exercises/renderer-contract.mjs';
import {validateObjective} from '../curriculum/contract.mjs';
import {resolveReviewedTarget} from '../shared-learning/identity-contract.mjs';
import {summarizeObjectiveEvidence} from '../mastery/objective-evidence.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=x=>typeof x==='string'&&uuid.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const invalid=()=>{throw new TypeError('invalid Reading Studio contract');};
export const READING_RUBRIC_VERSION='reading-rubric-v1';
export const READING_DIMENSIONS=Object.freeze({
 literal:'Identify explicitly stated information.',
 inference:'Select an inference supported by the passage.',
 vocabulary_context:'Recognize the meaning of a word in this context.'
});
// Only an already-authorized catalog projection can provide this object.
// The caller must bind the publication, exercise, objective and review IDs
// to real active immutable records. This function cannot verify provenance.
export function readingActivity(record,verifiedMappings){
 if(!exact(record,['exerciseVersionId','publicationId','objectiveId','objective','exercise','rubric','reviewId','rightsReview'])||
 ![record.exerciseVersionId,record.publicationId,record.objectiveId,record.reviewId].every(id)||
 !exact(record.rightsReview,['revisionId','dimension'])||record.rightsReview.revisionId!==record.publicationId||record.rightsReview.dimension!=='rights')invalid();
 const objective=validateObjective(record.objective);
 if(objective.skill!=='reading')invalid();
 const exercise=parseExercise(record.exercise),rubric=record.rubric;
 if(!exact(rubric,['version','dimension','criterion','recallIntent'])||rubric.version!==READING_RUBRIC_VERSION||
 !Object.hasOwn(READING_DIMENSIONS,rubric.dimension)||!text(rubric.criterion,600)||
 !['none','single-vocabulary'].includes(rubric.recallIntent))invalid();
 const choice=exercise.type==='single-choice'&&exercise.taskKind==='reading-comprehension';
 const cloze=exercise.type==='cloze-choice'||(exercise.type==='multi-blank'&&exercise.taskKind==='open-cloze');
 if(!choice&&!cloze&&exercise.type!=='gapped-text')invalid();
 // Multi-gap and cohesion tasks are not evidence of recall of one word.
 // Rubric labels are editorial decisions, not inferred from interaction type.
 if(rubric.recallIntent==='single-vocabulary'&&(!choice||rubric.dimension!=='vocabulary_context'))invalid();
 const target=resolveReviewedTarget(record.exerciseVersionId,verifiedMappings);
 if(rubric.recallIntent==='single-vocabulary'&&target.kind!=='vocabulary')throw Error('reviewed vocabulary mapping required');
 if(rubric.recallIntent==='none'&&target.kind==='vocabulary')throw Error('reading-only rubric conflicts with vocabulary mapping');
 return Object.freeze({
  exerciseVersionId:record.exerciseVersionId,publicationId:record.publicationId,objectiveId:record.objectiveId,
  objective,exercise,rubric:Object.freeze({...rubric,criterion:rubric.criterion.trim()}),
  // This is eligibility metadata only; no scheduling or grant.
  recallTarget:rubric.recallIntent==='single-vocabulary'?Object.freeze(target):null
 });
}
// Partition actual trusted attempt evidence by reviewed rubric for ONE learner
// and objective; reuse the existing mastery evidence summary per dimension.
// Reject unknown or ambiguous exercise classifications, never relabel support.
export function summarizeReadingEvidence(rows,{learnerId,objectiveId,activities}={}){
 if(!id(learnerId)||!id(objectiveId)||!Array.isArray(rows)||rows.length>10000||
 !Array.isArray(activities)||activities.length>10000)invalid();
 const byExercise=new Map();
 for(const a of activities){
  if(!a||a.objectiveId!==objectiveId||!id(a.exerciseVersionId)||
   a.rubric?.version!==READING_RUBRIC_VERSION||!Object.hasOwn(READING_DIMENSIONS,a.rubric.dimension)||
   byExercise.has(a.exerciseVersionId))invalid();
  byExercise.set(a.exerciseVersionId,a.rubric.dimension);
 }
 const overall=summarizeObjectiveEvidence(rows,{learnerId,objectiveId});
 const buckets=Object.fromEntries(Object.keys(READING_DIMENSIONS).map(k=>[k,[]]));
 for(const row of rows){
  const dimension=byExercise.get(row.exerciseVersionId);
  if(!dimension)throw Error('unclassified reading evidence');
  buckets[dimension].push(row);
 }
 return Object.freeze({model:READING_RUBRIC_VERSION,objectiveId,overall,
  dimensions:Object.fromEntries(Object.entries(buckets).map(([dimension,events])=>[
   dimension,summarizeObjectiveEvidence(events,{learnerId,objectiveId})
  ])),mastery:'unknown',transfer:'unknown',cefrEstimate:null});
}
