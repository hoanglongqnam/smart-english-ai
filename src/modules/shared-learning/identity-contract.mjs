// Pure shared-engine boundary. Trusted server inputs only; no authorization, I/O,
 // scheduling, balance mutation or data migration occurs in this module.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=x=>typeof x==='string'&&uuid.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const version=x=>Number.isSafeInteger(x)&&x>0;
const invalid=()=>{throw new TypeError('invalid shared engine contract');};
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00.000Z'))&&new Date(x+'T00:00:00.000Z').toISOString().slice(0,10)===x;
export const RECALL_POLICIES=Object.freeze({
 exercise:'ts-fsrs@5.4.2/FSRS-6',
 gardenLegacy:'fsrs6-daily-v1'
});
export const MAX_RECONCILIATION_ROWS=10000;
// Vocabulary entry IDs refer to immutable reviewed word/sense/version rows.
// Exercise version IDs are distinct even if the underlying text is identical.
export function recallTarget(input){
 if(exact(input,['kind','entryId','version'])&&input.kind==='vocabulary'&&id(input.entryId)&&version(input.version))
  return {kind:'vocabulary',entryId:input.entryId,version:input.version};
 if(exact(input,['kind','exerciseVersionId'])&&input.kind==='exercise'&&id(input.exerciseVersionId))
  return {kind:'exercise',exerciseVersionId:input.exerciseVersionId};
 return invalid();
}
export function recallTargetKey(input){
 const t=recallTarget(input);
 return t.kind==='vocabulary'?'vocabulary:'+t.entryId+':'+t.version:'exercise:'+t.exerciseVersionId;
}
// Do not infer a mapping from text or accept a client claim of review.
// This helper takes records already verified by a trusted catalog reader;
// it does not establish that those records are genuine or still available.
export function resolveReviewedTarget(exerciseVersionId,verifiedMappings){
 if(!id(exerciseVersionId)||!Array.isArray(verifiedMappings)||verifiedMappings.length>MAX_RECONCILIATION_ROWS)invalid();
 let target=null;
 for(const m of verifiedMappings){
  if(!exact(m,['exerciseVersionId','target','reviewId'])||!id(m.exerciseVersionId)||!id(m.reviewId))invalid();
  const t=recallTarget(m.target);
  if(t.kind!=='vocabulary')invalid();
  if(m.exerciseVersionId===exerciseVersionId){
   if(target!==null)throw Error('ambiguous reviewed mapping');
   target=t;
  }
 }
 return target??{kind:'exercise',exerciseVersionId};
}
// The policy is part of the identity of stored state, never inferred by
// comparing numeric FSRS fields. No legacy card conversion is authorized.
export function recallStateKey({learnerId,target,policy}={}){
 if(!id(learnerId)||!Object.values(RECALL_POLICIES).includes(policy))invalid();
 const t=recallTarget(target);
 if(t.kind==='exercise'&&policy!==RECALL_POLICIES.exercise)invalid();
 return JSON.stringify([learnerId,recallTargetKey(t),policy]);
}
// Canonical proposed ledger projection. Only existing known reward sources
// and amounts are accepted, not an arbitrary client reward setter.
export function rewardEvent(input){
 if(!exact(input,['learnerId','sourceKind','sourceKey','unit','amount'])||!id(input.learnerId))invalid();
 const {sourceKind,sourceKey,unit,amount}=input;
 const checkin=sourceKind==='daily_checkin'&&day(sourceKey)&&unit==='dew'&&[20,200].includes(amount);
 const growth=sourceKind==='vocabulary_daily'&&id(sourceKey)&&unit==='garden_growth'&&amount===1;
 const mission=sourceKind==='mission_completion_v1'&&id(sourceKey)&&unit==='mission_point'&&amount===1;
 if(!checkin&&!growth&&!mission)invalid();
 return {learnerId:input.learnerId,sourceKind,sourceKey,unit,amount};
}
export function rewardEventKey(input){
 const e=rewardEvent(input);
 return JSON.stringify([e.learnerId,e.sourceKind,e.sourceKey,e.unit]);
}
// Bounded, read-only reconciliation of an already-authorized snapshot for
// ONE learner. Exact duplicate source events are counted once; inconsistent
// amounts are rejected, not silently ignored as a successful replay.
// This is NOT a durable ledger or a migration/cutover implementation.
export function reconcileRewards(learnerId,events){
 if(!id(learnerId)||!Array.isArray(events)||events.length>MAX_RECONCILIATION_ROWS)invalid();
 const totals={dew:0,garden_growth:0,mission_point:0},seen=new Map();
 for(const row of events){
  const e=rewardEvent(row);
  if(e.learnerId!==learnerId)invalid();
  const key=rewardEventKey(e);
  if(seen.has(key)){
   if(seen.get(key)!==e.amount)throw Error('reward source conflict');
   continue;
  }
  seen.set(key,e.amount);
  totals[e.unit]+=e.amount;
  if(!Number.isSafeInteger(totals[e.unit]))invalid();
 }
 return {uniqueEvents:seen.size,duplicateEvents:events.length-seen.size,totals};
}
