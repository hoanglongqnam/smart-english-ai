import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecallReviewService,FSRS_TARGET} from '../src/modules/mastery/recall-review-contract.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const now='2026-01-01T00:00:00.000Z',due='2026-01-02T00:00:00.000Z';
const learnerId=uid(1),sessionId=uid(2),cardId=uid(3),reviewId=uid(4);
const initial={dueAt:now,lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0};
const request={cardId,reviewId,expectedRevision:0,rating:3};
function fixture(overrides={}){
 let card={learnerId,cardId,revision:0,scheduler:FSRS_TARGET,data:{...initial}},calls=0,commits=0,instant=now,live=true;
 const receipts=new Map();
 // Test double only: JS synchronous CAS simulates atomic storage; not a database or real FSRS.
 const store={async read({actor,cardId:key,reviewId:rid}){if(!live||actor.learnerId!==learnerId||key!==cardId)throw Error('denied');return structuredClone({card,receipt:receipts.get(rid)??null});},
 async commit({actor,expectedRevision,card:next,receipt}){if(!live||actor.learnerId!==learnerId)throw Error('denied');if(card.revision!==expectedRevision||receipts.has(receipt.reviewId))return false;card=structuredClone(next);receipts.set(receipt.reviewId,structuredClone(receipt));commits++;return true;}};
 const scheduler={id:FSRS_TARGET,async next(data,rating,at){calls++;return {...data,lastReviewAt:at,dueAt:due,reps:data.reps+1,stability:1,difficulty:5,state:2};}};
 const service=createRecallReviewService({verifyActor:async()=>({learnerId,sessionId}),store,scheduler,clock:()=>instant,...overrides});
 return {service,stats:()=>({calls,commits,revision:card.revision}),time:t=>{instant=t;},revoke:()=>{live=false;}};
}
test('a recall review records exact receipt, replay ignores changed server clock',async()=>{const f=fixture();const a=await f.service(request);f.time(due);assert.deepEqual(await f.service(request),a);assert.equal(a.dueAt,due);assert.deepEqual(f.stats(),{calls:1,commits:1,revision:1});assert.equal(Object.hasOwn(a,'mastery'),false);});
test('eight concurrent identical requests commit one immutable event',async()=>{const f=fixture();const results=await Promise.all(Array.from({length:8},()=>f.service(request)));assert.ok(results.every(r=>JSON.stringify(r)===JSON.stringify(results[0])));assert.equal(f.stats().commits,1);});
test('competing IDs at same revision cannot both commit',async()=>{const f=fixture();const r=await Promise.allSettled([f.service(request),f.service({...request,reviewId:uid(5)})]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.stats().commits,1);});
test('changed rating or revision on a replay conflicts',async()=>{const f=fixture();await f.service(request);await assert.rejects(f.service({...request,rating:4}),/conflict/);await assert.rejects(f.service({...request,expectedRevision:1}),/conflict/);});
test('client actor, schedule or invalid rating rejected',async()=>{const f=fixture();for(const patch of [{learnerId},{dueAt:due},{reviewedAt:now},{rating:0},{rating:5},{expectedRevision:-1}])await assert.rejects(f.service({...request,...patch}),TypeError);assert.equal(f.stats().commits,0);});
test('unverified actor and revoked session cannot access review',async()=>{const foreign=fixture({verifyActor:async()=>({learnerId:uid(99),sessionId})});await assert.rejects(foreign.service(request));const f=fixture();await f.service(request);f.revoke();await assert.rejects(f.service(request),/denied/);});
test('missing or wrong scheduler never falls back',()=>{assert.throws(()=>createRecallReviewService());assert.throws(()=>fixture({scheduler:{id:'other',next:()=>initial}}));});
test('malformed scheduler result cannot be persisted',async()=>{const f=fixture({scheduler:{id:FSRS_TARGET,next:()=>({...initial,stability:NaN})}});await assert.rejects(f.service(request),TypeError);assert.equal(f.stats().commits,0);});
test('invalid server clock fails closed',async()=>{const f=fixture();f.time('2026-02-30T00:00:00.000Z');await assert.rejects(f.service(request),TypeError);assert.equal(f.stats().commits,0);});
