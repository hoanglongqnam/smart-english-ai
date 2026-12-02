import test from 'node:test';
import assert from 'node:assert/strict';
import {fsrsProvider} from '../src/modules/mastery/fsrs-provider.mjs';
import {createRecallReviewService, FSRS_TARGET} from '../src/modules/mastery/recall-review-contract.mjs';
const now='2026-01-01T00:00:00.000Z';
const fresh={dueAt:now,lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0};
test('real FSRS-6 gives deterministic fixed-clock result',()=>{
  const expected={dueAt:'2026-01-01T00:10:00.000Z',lastReviewAt:now,stability:2.3065,difficulty:2.11810397,elapsedDays:0,scheduledDays:0,reps:1,lapses:0,learningSteps:1,state:1};
  for(let i=0;i<10;i++) assert.deepEqual(fsrsProvider.next(fresh,3,now),expected);
  assert.deepEqual(fresh,{dueAt:now,lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0});
});
test('ratings produce different schedules and subsequent review advances',()=>{
  const good=fsrsProvider.next(fresh,3,now), easy=fsrsProvider.next(fresh,4,now);
  assert.notEqual(good.dueAt,easy.dueAt);
  const second=fsrsProvider.next(good,3,good.dueAt);
  assert.equal(second.reps,2);
  assert.equal(second.lastReviewAt,good.dueAt);
  assert.ok(second.dueAt>second.lastReviewAt);
});
test('real provider integrates with review service and replay returns its original receipt',async()=>{
  const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
  const actor={learnerId:uid(1),sessionId:uid(2)},cardId=uid(3),reviewId=uid(4);
  let card={learnerId:actor.learnerId,cardId,revision:0,scheduler:FSRS_TARGET,data:fresh};
  let receipt=null;
  // This is only a service integration double, not a durable database or concurrency test.
  const store={read:async()=>structuredClone({card,receipt}),commit:async x=>{
    if(card.revision!==x.expectedRevision||receipt!==null)return false;
    card=structuredClone(x.card);receipt=structuredClone(x.receipt);return true;
  }};
  const service=createRecallReviewService({verifyActor:async()=>actor,store,scheduler:fsrsProvider,clock:()=>now});
  const request={cardId,reviewId,expectedRevision:0,rating:3};
  const first=await service(request);
  assert.equal(first.dueAt,'2026-01-01T00:10:00.000Z');
  assert.deepEqual(await service(request),first);
  assert.equal(card.revision,1);
});

import {sharedRecallProvider,createSharedRecallReviewService} from '../src/modules/shared-learning/recall-policy.mjs';
import {RECALL_POLICIES} from '../src/modules/shared-learning/identity-contract.mjs';
test('shared policy uses the exact pinned provider for all four ratings, no legacy fallback',()=>{
 const provider=sharedRecallProvider(RECALL_POLICIES.exercise);
 assert.equal(provider,fsrsProvider);
 const expected=['2026-01-01T00:01:00.000Z','2026-01-01T00:06:00.000Z','2026-01-01T00:10:00.000Z','2026-01-09T00:00:00.000Z'];
 for(const rating of [1,2,3,4])assert.equal(provider.next(fresh,rating,now).dueAt,expected[rating-1]);
 assert.throws(()=>sharedRecallProvider(RECALL_POLICIES.gardenLegacy),/unsupported/);
 assert.throws(()=>sharedRecallProvider('auto'),/unsupported/);
 assert.throws(()=>createSharedRecallReviewService(RECALL_POLICIES.gardenLegacy),/unsupported/);
});
