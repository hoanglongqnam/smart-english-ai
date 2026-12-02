import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {learningEnabled,learningDatabase,validId,type MissionSummary,type MissionState} from '@/modules/missions/server';
import {readingAssessmentLabActivities} from '@/modules/shared-learning/local-app-mode.mjs';
import {assembleReadingCatalogEntry,type ReadingLearnerView} from './reading-catalog.mjs';
import {createReadingAssessmentAdapter} from './reading-assessment-adapter.mjs';
import {parseAttempt} from '../missions/attempt-service.mjs';
export function readingAssessmentEnabled(){return learningEnabled()&&readingAssessmentLabActivities(process.env).length>0}
export function readingAssessmentVisible(userId:string){return readingAssessmentEnabled()&&readingAssessmentLabActivities(process.env)[0]?.learnerId===userId.toLowerCase()}
export function readingAssessmentKeys(){return readingAssessmentLabActivities(process.env).map(x=>x.key)}
async function access(key:string){
 const config=readingAssessmentLabActivities(process.env).find(x=>x.key===key);
 if(!config||!learningEnabled())return null;
 const actor=await verifiedActor();
 if(actor.userId.toLowerCase()!==config.learnerId)return null;
 return {config,actor,sql:learningDatabase()};
}
export type ReadingAssessmentView={view:ReadingLearnerView;session:{id:string;revision:number;completed:boolean;lastCorrect:boolean|null}|null};
export async function loadReadingAssessment(key:string):Promise<ReadingAssessmentView|null>{
 const accessInfo=await access(key);if(!accessInfo)return null;
 const {config,actor,sql}=accessInfo;
 return sql.begin(async tx=>{
  await tx.unsafe("set local statement_timeout='10s'");
  await tx.unsafe("set local lock_timeout='10s'");
  const [{result:items}]=await tx<{result:MissionSummary[]}[]>`select private.learning_list(${actor.userId}::uuid,${actor.sessionId}::uuid) as result`;
  const mission=items.find(m=>m.id===config.missionId);
  if(!mission||mission.stepCount!==1)throw new Error('READING_UNAVAILABLE');
  let snapshot:unknown;
  if(mission.sessionId){
   const [{result}]=await tx<{result:unknown}[]>`select private.reading_assessment_guard(${actor.userId}::uuid,${actor.sessionId}::uuid,${mission.sessionId}::uuid,${config.exerciseId}::uuid) as result`;
   snapshot=result;
  }else{
   const [{result}]=await tx<{result:unknown}[]>`select private.reading_catalog_entry(${actor.userId}::uuid,${actor.sessionId}::uuid,${config.exerciseId}::uuid) as result`;
   snapshot=result;
  }
  const {learnerView:view}=assembleReadingCatalogEntry(snapshot);
  if(view.exerciseVersionId!==config.exerciseId)throw new Error('READING_RESULT');
  if(!mission.sessionId)return {view,session:null};
  const [{result:state}]=await tx<{result:MissionState}[]>`select private.learning_state(${actor.userId}::uuid,${actor.sessionId}::uuid,${mission.sessionId}::uuid) as result`;
  if(state.sessionId!==mission.sessionId||state.stepCount!==1||typeof state.completed!=='boolean'||!Number.isInteger(state.revision)||state.revision!==(state.completed?1:0)||state.stepIndex!==state.revision||(state.completed?typeof state.lastCorrect!=='boolean':state.lastCorrect!==null))throw new Error('READING_RESULT');
  if(!state.completed&&(state.exercise?.id!==view.exercise.id||state.exercise.version!==view.exercise.version))throw new Error('READING_RESULT');
  return {view,session:{id:state.sessionId,revision:state.revision,completed:state.completed,lastCorrect:state.lastCorrect}};
 });
}
export async function startReadingAssessment(key:string){
 const accessInfo=await access(key);if(!accessInfo)throw new Error('READING_FORBIDDEN');
 const {config,actor,sql}=accessInfo;
 return sql.begin(async tx=>{
  await tx.unsafe("set local statement_timeout='10s'");
  await tx.unsafe("set local lock_timeout='10s'");
  const [{result:id}]=await tx<{result:string}[]>`select private.learning_start(${actor.userId}::uuid,${actor.sessionId}::uuid,${config.missionId}::uuid) as result`;
  if(!validId(id))throw new Error('READING_RESULT');
  const [{result}]=await tx<{result:unknown}[]>`select private.reading_assessment_guard(${actor.userId}::uuid,${actor.sessionId}::uuid,${id}::uuid,${config.exerciseId}::uuid) as result`;
  const {learnerView}=assembleReadingCatalogEntry(result);
  if(learnerView.exerciseVersionId!==config.exerciseId)throw new Error('READING_RESULT');
 });
}
export async function submitReadingAssessment(key:string,input:unknown){
 const attempt=parseAttempt(input),accessInfo=await access(key);if(!accessInfo)throw new Error('READING_FORBIDDEN');
 const {config,actor,sql}=accessInfo;
 // Match the configured mission's owned session; do not let a caller choose another mission.
 const [{result:items}]=await sql<{result:MissionSummary[]}[]>`select private.learning_list(${actor.userId}::uuid,${actor.sessionId}::uuid) as result`;
 if(items.find(m=>m.id===config.missionId)?.sessionId!==attempt.sessionId)throw new Error('READING_SESSION_BINDING');
 const submit=createReadingAssessmentAdapter({verifyActor:async()=>actor,clock:()=>new Date().toISOString(),exerciseVersionId:config.exerciseId,transaction:fn=>sql.begin(async tx=>{
  await tx.unsafe("set local statement_timeout='10s'");
  await tx.unsafe("set local lock_timeout='10s'");
  return fn(tx);
 })});
 return (await submit(attempt)).attempt;
}
