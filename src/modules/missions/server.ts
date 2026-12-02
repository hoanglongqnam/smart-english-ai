import 'server-only';
import postgres from 'postgres';
import {configured} from '@/infrastructure/supabase/server';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {createAttemptService,parseAttempt,type Actor,type Attempt,type Receipt} from './attempt-service.mjs';
import {sharedMissionLabLearner,readingAssessmentLabConfig,readingAssessmentLabActivities,listeningMissionLabConfig,writingMissionLabConfig,engagementMissionLabConfigs} from '../shared-learning/local-app-mode.mjs';
import {createMissionRecallAdapter} from '../shared-learning/mission-recall-adapter.mjs';
import {parseExercise,type Exercise} from '../exercises/renderer-contract.mjs';
import {summarizeObjectiveEvidence} from '../mastery/objective-evidence.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validId(value:unknown):value is string{return typeof value==='string'&&uuid.test(value)}
let connection:ReturnType<typeof postgres>|undefined;
export function learningEnabled(){return process.env.ENABLE_LEARNING==='1'&&configured()&&Boolean(process.env.LEARNING_DB_URL)}
function db(){
 if(!learningEnabled())throw new Error('LEARNING_DISABLED');
 const raw=process.env.LEARNING_DB_URL!;
 const url=new URL(raw);
 if(!/^postgres(ql)?:$/.test(url.protocol)||!/^smart_english_learning_login(?:\.[a-z0-9]+)?$/.test(decodeURIComponent(url.username))||!url.password||url.search)throw new Error('LEARNING_DB_CONFIG');
 const local=process.env.LEARNING_DB_LOCAL_TEST==='1'&&!process.env.VERCEL&&['127.0.0.1','localhost'].includes(url.hostname);
 return connection??=postgres(raw,{ssl:local?false:{rejectUnauthorized:true},prepare:false,max:2,connect_timeout:5,idle_timeout:10});
}
export {db as learningDatabase};
async function actor(){if(!learningEnabled())throw new Error('LEARNING_DISABLED');return verifiedActor()}
export type MissionSummary={id:string;title:string;version:number;stepCount:number;sessionId:string|null;stepIndex:number;completed:boolean};
export type MissionState={sessionId:string;title:string;revision:number;stepIndex:number;stepCount:number;completed:boolean;exercise:Exercise|null;passage:string|null;lastCorrect:boolean|null;lastExplanation?:string|null;listeningLab?:boolean;writingLab?:boolean};
// Server-only candidate. No route or client action exposes this projection.
export async function objectiveEvidenceSummary(objectiveId:unknown){
 if(!validId(objectiveId))throw new TypeError('invalid objective');
 const id=objectiveId.toLowerCase(),a=await actor(),sql=db();
 const [{result}]=await sql<{result:unknown}[]>`select private.learning_objective_evidence(${a.userId}::uuid,${a.sessionId}::uuid,${id}::uuid) as result`;
 return summarizeObjectiveEvidence(result,{learnerId:a.userId.toLowerCase(),objectiveId:id});
}
export async function listMissions(){
 const a=await actor(),sql=db();
 const [{result}]=await sql<{result:MissionSummary[]}[]>`select private.learning_list(${a.userId}::uuid,${a.sessionId}::uuid) as result`;
 if(!Array.isArray(result))throw new Error('LEARNING_RESULT');
 const pilots=[listeningMissionLabConfig(process.env),writingMissionLabConfig(process.env),...engagementMissionLabConfigs(process.env)];
 return result.filter(m=>m.id!==readingAssessmentLabConfig(process.env)?.missionId&&!readingAssessmentLabActivities(process.env).some(x=>x.missionId===m.id)&&pilots.every(p=>!p||m.id!==p.missionId||a.userId.toLowerCase()===p.learnerId));
}
export async function startMission(id:unknown){
 if(!validId(id))throw new TypeError('invalid mission');
 const a=await actor(),sql=db(),reading=readingAssessmentLabConfig(process.env);
 if(reading&&(reading.learnerId===a.userId.toLowerCase()||reading.missionId===id.toLowerCase()||readingAssessmentLabActivities(process.env).some(x=>x.missionId===id.toLowerCase())))throw new Error('READING_PILOT_BOUNDARY');
 for(const pilot of [listeningMissionLabConfig(process.env),writingMissionLabConfig(process.env),...engagementMissionLabConfigs(process.env)]){
  if(pilot&&id.toLowerCase()===pilot.missionId&&a.userId.toLowerCase()!==pilot.learnerId)throw new Error('SKILL_PILOT_BOUNDARY');
 }
 const [{result}]=await sql<{result:string}[]>`select private.learning_start(${a.userId}::uuid,${a.sessionId}::uuid,${id}::uuid) as result`;
 if(!validId(result))throw new Error('LEARNING_RESULT');
 return result;
}
// The existing gateway binds actor, live session and immutable mission versions.
async function skillPilotSession(a:Actor,sessionId:string){
 const listening=listeningMissionLabConfig(process.env),writing=writingMissionLabConfig(process.env);
 if(!listening&&!writing)return {listeningLab:false,writingLab:false};
 const [{result}]=await db()<{result:MissionSummary[]}[]>`select private.learning_list(${a.userId}::uuid,${a.sessionId}::uuid) as result`;
 const mission=result.find(m=>m.sessionId===sessionId);
 const matches=(config:typeof listening)=>{
  if(!config||mission?.id!==config.missionId)return false;
  if(a.userId.toLowerCase()!==config.learnerId)throw new Error('SKILL_PILOT_BOUNDARY');
  return true;
 };
 return {listeningLab:matches(listening),writingLab:matches(writing)};
}
export async function missionState(id:unknown):Promise<MissionState>{
 if(!validId(id))throw new TypeError('invalid session');
 const a=await actor(),sql=db();
 if(readingAssessmentLabConfig(process.env)?.learnerId===a.userId.toLowerCase())throw new Error('READING_PILOT_BOUNDARY');
 const [{result}]=await sql<{result:MissionState}[]>`select private.learning_state(${a.userId}::uuid,${a.sessionId}::uuid,${id}::uuid) as result`;
 if(!result||result.sessionId!==id||typeof result.completed!=='boolean'||!Number.isInteger(result.revision)||!Number.isInteger(result.stepIndex)||!Number.isInteger(result.stepCount))throw new Error('LEARNING_RESULT');
 const pilot=await skillPilotSession(a,id);
 const explanation=result.revision>0?await sql<{value:string|null}[]>`select private.grade6_last_explanation(${a.userId}::uuid,${a.sessionId}::uuid,${id}::uuid) as value`:null;
 return {sessionId:result.sessionId,title:result.title,revision:result.revision,stepIndex:result.stepIndex,stepCount:result.stepCount,completed:result.completed,
 exercise:result.completed?null:parseExercise(result.exercise),passage:result.completed?null:result.passage,lastCorrect:result.lastCorrect,lastExplanation:explanation?.[0]?.value??null,...pilot};
}
async function prepare(a:Actor,x:Attempt){
 const sql=db();
 const [{result}]=await sql<{result:unknown}[]>`select private.learning_prepare(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text) as result`;
 return result;
}
async function commit(a:Actor,x:Attempt,s:{exerciseId:string;correct:boolean;modelVersion:string}){
 const sql=db();
 const [{result}]=await sql<{result:unknown}[]>`select private.learning_commit(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text,${s.exerciseId}::uuid,${s.correct}::boolean,${s.modelVersion}::text) as result`;
 return result;
}
export async function submitAttempt(input:unknown):Promise<Receipt>{
 const attempt=parseAttempt(input),a=await actor();
 // The dedicated synthetic Reading learner cannot submit through ordinary Mission actions.
 if(readingAssessmentLabConfig(process.env)?.learnerId===a.userId.toLowerCase())throw new Error('READING_PILOT_BOUNDARY');
 await skillPilotSession(a,attempt.sessionId);
 if(sharedMissionLabLearner(process.env)===a.userId.toLowerCase()){
  // One server-only transaction. Once selected, never silently use the
  // legacy scoring write if the mapped card, session or receipt fails.
  const sql=db();
  const submit=createMissionRecallAdapter({
   verifyActor:async()=>a,clock:()=>new Date().toISOString(),
   transaction:fn=>sql.begin(async tx=>{
    await tx.unsafe("set local statement_timeout='10s'");
    await tx.unsafe("set local lock_timeout='10s'");
    return fn(tx);
   })
  });
  return (await submit(attempt)).attempt;
 }
 return createAttemptService({verifySession:async()=>a,prepare,commit})(attempt);
}
export function learningError(error:unknown){
 const code=typeof error==='object'&&error!==null&&'code' in error?String(error.code):'';
 if(error instanceof Error&&error.message==='AUTH_REQUIRED')return 'auth';
 if(code==='42501')return 'forbidden';
 if(['55000','23505','P0002'].includes(code))return 'conflict';
 if(error instanceof TypeError||['22023','22P02','23514'].includes(code))return 'invalid';
 return 'unavailable';
}
