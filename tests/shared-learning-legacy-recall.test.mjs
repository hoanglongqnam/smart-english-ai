import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenLocalDay,previewLegacyRestart} from '../src/modules/shared-learning/legacy-recall-plan.mjs';
import {RECALL_POLICIES} from '../src/modules/shared-learning/identity-contract.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const learnerId=uid(1),wordId=uid(2),modelVersion=RECALL_POLICIES.gardenLegacy;
const legacy={wordId,modelVersion,dueOn:'2026-01-03',lastReviewOn:'2026-01-01',stability:2.3065,difficulty:2.11810397,reviews:1};
const event={learnerId,wordId,sourceSession:uid(3),sourcePosition:1,rating:3,reviewedOn:legacy.lastReviewOn,dueOn:legacy.dueOn,stability:legacy.stability,difficulty:legacy.difficulty,modelVersion};
const input={learnerId,target:{kind:'vocabulary',entryId:wordId,version:1},legacy,events:[event],asOf:'2026-01-02T17:00:00.000Z'};
test('Garden calendar boundary is explicit and validates the UTC instant',()=>{
 assert.equal(gardenLocalDay('2026-01-02T16:59:59.999Z'),'2026-01-02');
 assert.equal(gardenLocalDay('2026-01-02T17:00:00.000Z'),'2026-01-03');
 assert.equal(gardenLocalDay('2026-12-31T17:00:00.000Z'),'2027-01-01');
 assert.throws(()=>gardenLocalDay('2026-02-30T00:00:00.000Z'),TypeError);
});
test('complete date-only history remains HOLD without creating a converted card',()=>{
 const before=structuredClone(input),p=previewLegacyRestart(input);
 assert.equal(p.status,'HOLD_REVIEW');assert.equal(p.reason,'date_only_history_requires_reviewed_restart_or_verified_timestamp_evidence');
 assert.equal(p.eligibleByLegacyDay,true);assert.equal(p.requiresExplicitApproval,true);
 assert.equal(p.notBeforeLocalDay,'2026-01-03');assert.equal(p.proposedPolicy,RECALL_POLICIES.exercise);
 for(const k of ['card','data','dueAt','reviewedAt','stability','difficulty','approved'])assert.equal(Object.hasOwn(p,k),false);
 assert.deepEqual(input,before);
});
test('prior due day is not advanced by a proposed restart',()=>{
 const p=previewLegacyRestart({...input,asOf:'2026-01-02T16:59:59.999Z'});
 assert.equal(p.eligibleByLegacyDay,false);assert.equal(p.notBeforeLocalDay,legacy.dueOn);
});
test('missing history, mismatched tail and future evidence remain HOLD',()=>{
 assert.equal(previewLegacyRestart({...input,events:[]}).reason,'incomplete_legacy_history');
 assert.equal(previewLegacyRestart({...input,legacy:{...legacy,stability:3}}).reason,'legacy_snapshot_mismatch');
 assert.equal(previewLegacyRestart({...input,asOf:'2025-12-31T00:00:00.000Z'}).reason,'future_legacy_review');
});
test('source collision and ambiguous day order are rejected',()=>{
 assert.throws(()=>previewLegacyRestart({...input,events:[event,event]}),/duplicate/);
 assert.throws(()=>previewLegacyRestart({...input,events:[event,{...event,sourceSession:uid(4)}]}),/ambiguous/);
});
test('wrong learner, identity, policy, calendar or malformed evidence fail closed',()=>{
 for(const patch of [{events:[{...event,learnerId:uid(9)}]},{events:[{...event,sourcePosition:0}]},{events:[{...event,rating:5}]},{events:[{...event,dueOn:'2026-02-30'}]},{target:{kind:'exercise',exerciseVersionId:wordId}},{legacy:{...legacy,wordId:uid(8)}},{legacy:{...legacy,modelVersion:RECALL_POLICIES.exercise}},{legacy:{...legacy,reviews:10001}},{legacy:{...legacy,difficulty:NaN}}])assert.throws(()=>previewLegacyRestart({...input,...patch}),TypeError);
});
