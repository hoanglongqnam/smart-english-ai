// Read-only legacy migration preflight. Inputs must be a verified, consistent
// catalog/actor/source snapshot assembled by a trusted server. This does not
// authorize a migration, establish provenance, or create a writable card.
import {recallTarget,recallStateKey,RECALL_POLICIES,MAX_RECONCILIATION_ROWS} from './identity-contract.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=x=>typeof x==='string'&&uuid.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&iso(x+'T00:00:00.000Z');
const range=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const invalid=()=>{throw new TypeError('invalid legacy recall snapshot');};
const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit'});
export function gardenLocalDay(instant){
 if(!iso(instant))invalid();
 const p=Object.fromEntries(calendar.formatToParts(new Date(instant)).map(x=>[x.type,x.value]));
 const d=p.year.padStart(4,'0')+'-'+p.month+'-'+p.day;
 if(!day(d))invalid();
 return d;
}
const validState=x=>day(x.dueOn)&&day(x.reviewedOn)&&x.dueOn>x.reviewedOn&&range(x.stability,0.001,36500)&&range(x.difficulty,1,10);
export function previewLegacyRestart(input){
 if(!exact(input,['learnerId','target','legacy','events','asOf'])||!id(input.learnerId)||!iso(input.asOf))invalid();
 const target=recallTarget(input.target),c=input.legacy;
 if(target.kind!=='vocabulary'||!exact(c,['wordId','modelVersion','dueOn','lastReviewOn','stability','difficulty','reviews'])||
 c.wordId!==target.entryId||c.modelVersion!==RECALL_POLICIES.gardenLegacy||
 !Number.isSafeInteger(c.reviews)||c.reviews<1||c.reviews>MAX_RECONCILIATION_ROWS||
 !validState({...c,reviewedOn:c.lastReviewOn})||!Array.isArray(input.events)||input.events.length>MAX_RECONCILIATION_ROWS)invalid();
 const asOfDay=gardenLocalDay(input.asOf);
 const output={status:'HOLD_REVIEW',target,legacyKey:recallStateKey({learnerId:input.learnerId,target,policy:c.modelVersion}),
 proposedPolicy:RECALL_POLICIES.exercise,reviewCount:c.reviews,retainedEventCount:input.events.length,
 legacyDueOn:c.dueOn,asOfDay,notBeforeLocalDay:c.dueOn,
 eligibleByLegacyDay:asOfDay>=c.dueOn,requiresExplicitApproval:true};
 const events=[],seen=new Set();
 for(const e of input.events){
  if(!exact(e,['learnerId','wordId','sourceSession','sourcePosition','rating','reviewedOn','dueOn','stability','difficulty','modelVersion'])||
  e.learnerId!==input.learnerId||e.wordId!==c.wordId||!id(e.sourceSession)||
  !Number.isInteger(e.sourcePosition)||e.sourcePosition<1||e.sourcePosition>5||![1,2,3,4].includes(e.rating)||
  e.modelVersion!==c.modelVersion||!validState(e))invalid();
  const key=e.sourceSession+':'+e.sourcePosition;
  if(seen.has(key))throw Error('duplicate legacy source event');
  seen.add(key);events.push({...e});
 }
 events.sort((a,b)=>a.reviewedOn.localeCompare(b.reviewedOn));
 if(events.some((e,i)=>i>0&&e.reviewedOn===events[i-1].reviewedOn))throw Error('ambiguous legacy event order');
 if(events.some(e=>e.reviewedOn>asOfDay)||c.lastReviewOn>asOfDay)return {...output,reason:'future_legacy_review'};
 if(events.length!==c.reviews)return {...output,reason:'incomplete_legacy_history'};
 const last=events.at(-1);
 if(last.reviewedOn!==c.lastReviewOn||last.dueOn!==c.dueOn||last.stability!==c.stability||last.difficulty!==c.difficulty)
  return {...output,reason:'legacy_snapshot_mismatch'};
 // Date-only receipts cannot reconstruct the intraday timestamp or learning
 // steps. Do not synthesize review timestamps, copy stability/difficulty,
 // create a fresh card, grant a reward or claim an exact replay.
 return {...output,reason:'date_only_history_requires_reviewed_restart_or_verified_timestamp_evidence'};
}
