// Recall scheduling contract only. No default scheduler and no proficiency inference.
// A separately audited provider and a durable atomic store are required for actual use.
export const FSRS_TARGET='ts-fsrs@5.4.2/FSRS-6';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=x=>typeof x==='string'&&uuid.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const timestamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const invalid=()=>{throw new TypeError('invalid recall contract');};
const conflict=()=>{throw new Error('review conflict');};
const dataKeys=['dueAt','lastReviewAt','stability','difficulty','elapsedDays','scheduledDays','reps','lapses','learningSteps','state'];
function cardData(d){
 if(!exact(d,dataKeys)||!timestamp(d.dueAt)||(d.lastReviewAt!==null&&!timestamp(d.lastReviewAt))||
 !Number.isFinite(d.stability)||d.stability<0||!Number.isFinite(d.difficulty)||d.difficulty<0||d.difficulty>10||
 !['elapsedDays','scheduledDays','reps','lapses','learningSteps'].every(k=>integer(d[k]))||
 ![0,1,2,3].includes(d.state)||d.lapses>d.reps||
 (d.reps===0?(d.state!==0||d.lastReviewAt!==null):(d.state===0||d.lastReviewAt===null||d.difficulty<1||d.stability<=0)))invalid();
 return {...d};
}
function request(x){
 if(!exact(x,['cardId','reviewId','expectedRevision','rating'])||!id(x.cardId)||!id(x.reviewId)||!integer(x.expectedRevision)||x.expectedRevision>=Number.MAX_SAFE_INTEGER||![1,2,3,4].includes(x.rating))invalid();
 return {...x};
}
function validateReceipt(receipt,a,x){
 if(!exact(receipt,['learnerId','cardId','reviewId','expectedRevision','revision','rating','reviewedAt','dueAt','scheduler'])||
 receipt.learnerId!==a||receipt.cardId!==x.cardId||receipt.reviewId!==x.reviewId||
 receipt.expectedRevision!==x.expectedRevision||receipt.revision!==x.expectedRevision+1||receipt.rating!==x.rating||
 receipt.scheduler!==FSRS_TARGET||!timestamp(receipt.reviewedAt)||!timestamp(receipt.dueAt)||receipt.dueAt<=receipt.reviewedAt)conflict();
 return {...receipt};
}
function snapshot(s,a,x){
 if(!exact(s,['card','receipt'])||!s.card)invalid();
 const c=s.card;
 if(!exact(c,['learnerId','cardId','revision','scheduler','data'])||c.learnerId!==a||c.cardId!==x.cardId||!integer(c.revision)||c.scheduler!==FSRS_TARGET)invalid();
 return {card:{...c,data:cardData(c.data)},receipt:s.receipt};
}
// store.read takes actor+card+review IDs; must read a consistent snapshot and never reveal another learner.
// store.commit atomically verifies live session, ownership, catalog availability, expected revision,
// and unique learner/card/review ID, appends immutable receipt and updates card, or returns false.
// The service never retries a different revision. A replay returns the original receipt, not a new due date.
export function createRecallReviewService({verifyActor,store,scheduler,clock}={}){
 if(typeof verifyActor!=='function'||typeof store?.read!=='function'||typeof store?.commit!=='function'||
 scheduler?.id!==FSRS_TARGET||typeof scheduler?.next!=='function'||typeof clock!=='function')invalid();
 return async input=>{
  const x=request(input),actor=await verifyActor();
  if(!id(actor?.learnerId)||!id(actor?.sessionId))invalid();
  const a=actor.learnerId;
  const read=async()=>snapshot(await store.read({actor,cardId:x.cardId,reviewId:x.reviewId}),a,x);
  const before=await read();
  if(before.receipt!==null)return validateReceipt(before.receipt,a,x);
  const c=before.card;
  if(c.revision!==x.expectedRevision)conflict();
  const reviewedAt=clock();
  if(!timestamp(reviewedAt)||(c.data.lastReviewAt!==null&&reviewedAt<=c.data.lastReviewAt))invalid();
  const next=cardData(await scheduler.next({...c.data},x.rating,reviewedAt));
  if(next.lastReviewAt!==reviewedAt||next.dueAt<=reviewedAt||next.reps!==c.data.reps+1||next.lapses<c.data.lapses||next.lapses>c.data.lapses+1)invalid();
  const receipt={learnerId:a,cardId:x.cardId,reviewId:x.reviewId,expectedRevision:x.expectedRevision,revision:x.expectedRevision+1,rating:x.rating,reviewedAt,dueAt:next.dueAt,scheduler:FSRS_TARGET};
  const committed=await store.commit({actor,expectedRevision:x.expectedRevision,card:{...c,revision:receipt.revision,data:next},receipt});
  if(committed===true)return {...receipt};
  if(committed!==false)invalid();
  const after=await read();
  if(after.receipt!==null)return validateReceipt(after.receipt,a,x);
  return conflict();
 };
}
