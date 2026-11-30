// Shared trusted-server orchestration. No browser entry point, no key in receipts.
import {scoreExercise} from '../exercises/scoring-core.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseAttempt(v){
 const fields=['sessionId','expectedRevision','idempotencyKey','response'];
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==fields.length||fields.some(k=>!Object.hasOwn(v,k))||
 typeof v.sessionId!=='string'||!uuid.test(v.sessionId)||typeof v.idempotencyKey!=='string'||!uuid.test(v.idempotencyKey)||
 !Number.isInteger(v.expectedRevision)||v.expectedRevision<0||v.expectedRevision>=2147483647||
 typeof v.response!=='string'||!v.response.trim()||v.response.length>500)throw new TypeError('invalid attempt');
 return Object.freeze({sessionId:v.sessionId,expectedRevision:v.expectedRevision,idempotencyKey:v.idempotencyKey,response:v.response});
}
function receipt(v){
 if(!v||v.kind!=='receipt'||typeof v.attemptId!=='string'||!uuid.test(v.attemptId)||typeof v.correct!=='boolean'||!Number.isInteger(v.revision)||!Number.isInteger(v.stepIndex)||typeof v.completed!=='boolean')throw new Error('invalid receipt');
 return Object.freeze({attemptId:v.attemptId,correct:v.correct,revision:v.revision,stepIndex:v.stepIndex,completed:v.completed});
}
export function createAttemptService({verifySession,prepare,commit}){
 if([verifySession,prepare,commit].some(x=>typeof x!=='function'))throw new TypeError('missing gateway');
 return async input=>{
  const attempt=parseAttempt(input);
  const actor=await verifySession();
  if(!actor||typeof actor.userId!=='string'||!uuid.test(actor.userId)||typeof actor.sessionId!=='string'||!uuid.test(actor.sessionId)||actor.isAnonymous!==false)throw new Error('AUTH_REQUIRED');
  const identity=Object.freeze({userId:actor.userId,sessionId:actor.sessionId});
  const prepared=await prepare(identity,attempt);
  if(prepared?.kind==='receipt')return receipt(prepared);
  if(prepared?.kind!=='score'||typeof prepared.exerciseId!=='string'||!uuid.test(prepared.exerciseId))throw new Error('invalid preparation');
  const score=scoreExercise(prepared.exercise,prepared.answerKey,attempt.response);
  return receipt(await commit(identity,attempt,{exerciseId:prepared.exerciseId,correct:score.correct,modelVersion:score.modelVersion}));
 };
}
