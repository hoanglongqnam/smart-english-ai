// Trusted-server candidate only; no browser action or live route.
import {createAttemptService,parseAttempt} from '../missions/attempt-service.mjs';
import {createRecallPostgresStore} from '../mastery/recall-postgres-store.mjs';
import {createSharedRecallReviewService} from './recall-policy.mjs';
import {RECALL_POLICIES} from './identity-contract.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The supplied transaction runner must commit only after the callback succeeds,
// or roll back on every exception. In production it must be restricted sql.begin.
export function createMissionRecallAdapter({transaction,verifyActor,clock}={}){
 if([transaction,verifyActor,clock].some(f=>typeof f!=='function'))throw new TypeError('trusted transaction required');
 return async input=>{
  const attempt=parseAttempt(input),verified=await verifyActor();
  if(!verified||verified.isAnonymous!==false||!uuid.test(verified.userId??'')||!uuid.test(verified.sessionId??''))throw Error('AUTH_REQUIRED');
  const actor={userId:verified.userId.toLowerCase(),sessionId:verified.sessionId.toLowerCase(),isAnonymous:false};
  return transaction(async sql=>{
   const submit=createAttemptService({
    verifySession:async()=>actor,
    prepare:async(a,x)=>(await sql`select private.learning_prepare(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text) as result`)[0].result,
    commit:async(a,x,s)=>(await sql`select private.shared_mission_commit_with_recall(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text,${s.exerciseId}::uuid,${s.correct}::boolean,${s.modelVersion}::text) as result`)[0].result
   });
   const result=await submit(attempt);
   const request=(await sql`select private.shared_mission_recall_request(${actor.userId}::uuid,${actor.sessionId}::uuid,${result.attemptId}::uuid) as result`)[0].result;
   if(request?.reviewId!==result.attemptId||request?.rating!==(result.correct?3:1))throw Error('mission recall source conflict');
   const review=createSharedRecallReviewService(RECALL_POLICIES.exercise,{verifyActor:async()=>({learnerId:actor.userId,sessionId:actor.sessionId}),store:createRecallPostgresStore(sql),clock});
   const recall=await review(request);
   return {attempt:result,recall};
  });
 };
}
