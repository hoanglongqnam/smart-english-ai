// Trusted-server candidate; never import into a browser or expose a rating.
// The outer runner must commit only after all scoring/recall writes succeed.
import {createAttemptService,parseAttempt} from '../missions/attempt-service.mjs';
import {createMissionRecallAdapter} from '../shared-learning/mission-recall-adapter.mjs';
import {assembleReadingCatalogEntry} from './reading-catalog.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function createReadingAssessmentAdapter({transaction,verifyActor,clock,exerciseVersionId}={}){
 if([transaction,verifyActor,clock].some(f=>typeof f!=='function')||typeof exerciseVersionId!=='string'||!uuid.test(exerciseVersionId))
  throw new TypeError('trusted reading binding required');
 return async input=>{
  const attempt=parseAttempt(input),a=await verifyActor();
  if(!a||a.isAnonymous!==false||typeof a.userId!=='string'||typeof a.sessionId!=='string'||!uuid.test(a.userId.toLowerCase())||!uuid.test(a.sessionId.toLowerCase()))throw Error('AUTH_REQUIRED');
  const actor={userId:a.userId.toLowerCase(),sessionId:a.sessionId.toLowerCase(),isAnonymous:false};
  return transaction(async sql=>{
   const [{result:snapshot}]=await sql`select private.reading_assessment_guard(${actor.userId}::uuid,${actor.sessionId}::uuid,${attempt.sessionId}::uuid,${exerciseVersionId}::uuid) as result`;
   const {activity}=assembleReadingCatalogEntry(snapshot);
   if(activity.exerciseVersionId!==exerciseVersionId)throw Error('reading catalog binding mismatch');
   if(activity.recallTarget!==null){
    // The existing shared adapter executes inside this SAME guarded transaction.
    // Failure propagates; never fall back to the ordinary Mission write.
    return createMissionRecallAdapter({transaction:fn=>fn(sql),verifyActor:async()=>actor,clock})(attempt);
   }
   const submit=createAttemptService({
    verifySession:async()=>actor,
    prepare:async(a,x)=>{
     const [{result}]=await sql`select private.learning_prepare(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text) as result`;
     if(result?.kind==='score'&&result.exerciseId!==exerciseVersionId)throw Error('reading attempt binding mismatch');
     return result;
    },
    commit:async(a,x,s)=>(await sql`select private.learning_commit(${a.userId}::uuid,${a.sessionId}::uuid,${x.sessionId}::uuid,${x.expectedRevision}::integer,${x.idempotencyKey}::uuid,${x.response}::text,${s.exerciseId}::uuid,${s.correct}::boolean,${s.modelVersion}::text) as result`)[0].result
   });
   return {attempt:await submit(attempt),recall:null};
  });
 };
}
