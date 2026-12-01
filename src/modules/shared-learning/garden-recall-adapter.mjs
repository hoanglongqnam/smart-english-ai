// Trusted server only. No browser route, legacy schedule fallback or direct card creation.
import {createRecallPostgresStore} from '../mastery/recall-postgres-store.mjs';
import {createSharedRecallReviewService} from './recall-policy.mjs';
import {RECALL_POLICIES} from './identity-contract.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createGardenRecallAdapter({transaction,verifyActor,clock}={}){
 if([transaction,verifyActor,clock].some(f=>typeof f!=='function'))throw new TypeError('trusted transaction required');
 return async input=>{
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||
   typeof input.dayId!=='string'||!uuid.test(input.dayId)||!Number.isInteger(input.position)||input.position<1||input.position>5||
   !Number.isInteger(input.choice)||input.choice<1||input.choice>4)throw new TypeError('invalid garden answer');
  const a=await verifyActor();
  if(!a||a.isAnonymous!==false||typeof a.userId!=='string'||!uuid.test(a.userId)||typeof a.sessionId!=='string'||!uuid.test(a.sessionId))throw Error('AUTH_REQUIRED');
  const actor={learnerId:a.userId.toLowerCase(),sessionId:a.sessionId.toLowerCase()};
  return transaction(async sql=>{
   const [{result}]=await sql`select private.shared_garden_answer(${actor.learnerId}::uuid,${actor.sessionId}::uuid,${input.dayId}::uuid,${input.position}::integer,${input.choice}::integer) as result`;
   if(typeof result?.state?.feedback?.correct!=='boolean'||result?.recallRequest?.rating!==(result.state.feedback.correct?3:1))throw Error('garden recall source conflict');
   const review=createSharedRecallReviewService(RECALL_POLICIES.exercise,{verifyActor:async()=>actor,store:createRecallPostgresStore(sql),clock});
   const recall=await review(result.recallRequest);
   return {state:result.state,recall};
  });
 };
}
