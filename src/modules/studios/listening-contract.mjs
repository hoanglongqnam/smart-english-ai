// Phase 07B.1: trusted, read-only metadata and objective evidence.
// No authorization, media delivery, scoring, persistence, scheduling or rewards.
import {parseExercise} from '../exercises/renderer-contract.mjs';
import {validateObjective} from '../curriculum/contract.mjs';
import {summarizeObjectiveEvidence} from '../mastery/objective-evidence.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=x=>typeof x==='string'&&uuid.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const invalid=()=>{throw new TypeError('invalid Listening Studio contract');};
export const LISTENING_RUBRIC_VERSION='listening-rubric-v1';
export const LISTENING_DIMENSIONS=Object.freeze({
 gist:'Identify the main idea or purpose of spoken language.',
 detail:'Identify explicitly stated details in spoken language.',
 inference:'Select an inference supported by spoken language.'
});

// The trusted catalog must verify active publication, immutable audio and
// exercise versions, and actual reviews; IDs here are not proof of approval.
// Only the initial objective single-choice variant is accepted.
export function listeningActivity(record){
 if(!exact(record,['exerciseVersionId','publicationId','objectiveId','objective','exercise','audio','rubric','reviewId','rightsReview'])||
 ![record.exerciseVersionId,record.publicationId,record.objectiveId,record.reviewId].every(id))invalid();
 const objective=validateObjective(record.objective);
 if(objective.skill!=='listening')invalid();
 const audio=record.audio,rights=record.rightsReview;
 if(!exact(audio,['revisionId','publicationId','durationMs'])||!id(audio.revisionId)||
 audio.publicationId!==record.publicationId||!Number.isSafeInteger(audio.durationMs)||audio.durationMs<1||audio.durationMs>300000||
 !exact(rights,['reviewId','revisionId','dimension'])||!id(rights.reviewId)||rights.revisionId!==audio.revisionId||rights.dimension!=='rights')invalid();
 const exercise=parseExercise(record.exercise);
 if(exercise.type!=='single-choice'||(Object.hasOwn(exercise,'taskKind')&&exercise.taskKind!=='true-false'))invalid();
 const rubric=record.rubric;
 if(!exact(rubric,['version','dimension','criterion'])||rubric.version!==LISTENING_RUBRIC_VERSION||
 !Object.hasOwn(LISTENING_DIMENSIONS,rubric.dimension)||typeof rubric.criterion!=='string'||!rubric.criterion.trim()||rubric.criterion.length>600)invalid();
 return Object.freeze({
  exerciseVersionId:record.exerciseVersionId,publicationId:record.publicationId,objectiveId:record.objectiveId,
  objective,exercise,audio:Object.freeze({...audio}),
  rubric:Object.freeze({...rubric,criterion:rubric.criterion.trim()})
 });
}

// A transcript, revealing caption or equivalent textual answer aid cannot
// produce independent listening evidence. Inputs must be trusted server facts.
// Replay alone is not an aid; policy/attempt controls are a later gate.
export function listeningSupport({support,transcriptExposed}={}){
 if(!['independent','hinted','assisted'].includes(support)||typeof transcriptExposed!=='boolean')invalid();
 return transcriptExposed?'assisted':support;
}

// The shared evidence summary deduplicates attempts and rejects ownership
// mismatches. Rubric classification is editorial, never inferred from score.
// Persisted support must already reflect server-observed aid exposure.
export function summarizeListeningEvidence(rows,{learnerId,objectiveId,activities}={}){
 if(!id(learnerId)||!id(objectiveId)||!Array.isArray(rows)||rows.length>10000||
 !Array.isArray(activities)||activities.length>10000)invalid();
 const byExercise=new Map();
 for(const a of activities){
  if(!a||a.objectiveId!==objectiveId||!id(a.exerciseVersionId)||a.objective?.skill!=='listening'||
   a.rubric?.version!==LISTENING_RUBRIC_VERSION||!Object.hasOwn(LISTENING_DIMENSIONS,a.rubric.dimension)||
   byExercise.has(a.exerciseVersionId))invalid();
  byExercise.set(a.exerciseVersionId,a.rubric.dimension);
 }
 const overall=summarizeObjectiveEvidence(rows,{learnerId,objectiveId});
 const buckets=Object.fromEntries(Object.keys(LISTENING_DIMENSIONS).map(k=>[k,[]]));
 for(const row of rows){
  const dimension=byExercise.get(row.exerciseVersionId);
  if(!dimension)throw Error('unclassified listening evidence');
  buckets[dimension].push(row);
 }
 return Object.freeze({model:LISTENING_RUBRIC_VERSION,objectiveId,overall,
  dimensions:Object.fromEntries(Object.entries(buckets).map(([dimension,events])=>[
   dimension,summarizeObjectiveEvidence(events,{learnerId,objectiveId})
  ])),mastery:'unknown',transfer:'unknown',cefrEstimate:null});
}
