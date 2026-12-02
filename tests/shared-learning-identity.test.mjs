import test from 'node:test';
import assert from 'node:assert/strict';
import {recallTarget,recallTargetKey,resolveReviewedTarget,recallStateKey,RECALL_POLICIES,rewardEvent,rewardEventKey,reconcileRewards,MAX_RECONCILIATION_ROWS} from '../src/modules/shared-learning/identity-contract.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const learnerId=uid(1),entryId=uid(2),exerciseVersionId=entryId;
const word={kind:'vocabulary',entryId,version:1},exercise={kind:'exercise',exerciseVersionId};
const mapping={exerciseVersionId,target:word,reviewId:uid(3)};
const dew={learnerId,sourceKind:'daily_checkin',sourceKey:'2026-01-01',unit:'dew',amount:20};
const growth={learnerId,sourceKind:'vocabulary_daily',sourceKey:uid(4),unit:'garden_growth',amount:1};
const mission={learnerId,sourceKind:'mission_completion_v1',sourceKey:uid(4),unit:'mission_point',amount:1};
test('typed target identity distinguishes matching UUIDs and vocabulary versions',()=>{
 assert.notEqual(recallTargetKey(word),recallTargetKey(exercise));
 assert.notEqual(recallTargetKey(word),recallTargetKey({...word,version:2}));
 assert.deepEqual(recallTarget(word),word);
 for(const bad of [{...word,version:0},{...word,version:1.5},{...word,word:'cat'},{...exercise,exerciseVersionId:'bad'},{kind:'vocabulary',entryId}])assert.throws(()=>recallTarget(bad),TypeError);
});
test('unmapped exercises stay separate; only explicit trusted mapping resolves vocabulary',()=>{
 assert.deepEqual(resolveReviewedTarget(exerciseVersionId,[]),exercise);
 assert.deepEqual(resolveReviewedTarget(exerciseVersionId,[mapping]),word);
 assert.deepEqual(resolveReviewedTarget(uid(9),[mapping]),{kind:'exercise',exerciseVersionId:uid(9)});
});
test('ambiguous and malformed reviewed mappings fail closed',()=>{
 assert.throws(()=>resolveReviewedTarget(exerciseVersionId,[mapping,mapping]),/ambiguous/);
 assert.throws(()=>resolveReviewedTarget(exerciseVersionId,[{...mapping,target:{...word,version:2}},mapping]),/ambiguous/);
 for(const bad of [{...mapping,reviewId:null},{...mapping,target:exercise},{...mapping,approved:true}])assert.throws(()=>resolveReviewedTarget(exerciseVersionId,[bad]),TypeError);
});
test('recall state is separated by learner, typed target and versioned policy',()=>{
 const a={learnerId,target:word,policy:RECALL_POLICIES.exercise};
 assert.notEqual(recallStateKey(a),recallStateKey({...a,learnerId:uid(9)}));
 assert.notEqual(recallStateKey(a),recallStateKey({...a,target:exercise}));
 assert.notEqual(recallStateKey(a),recallStateKey({...a,policy:RECALL_POLICIES.gardenLegacy}));
 assert.throws(()=>recallStateKey({...a,policy:'auto'}),TypeError);
 assert.throws(()=>recallStateKey({...a,target:exercise,policy:RECALL_POLICIES.gardenLegacy}),TypeError);
});
test('existing reward sources keep exact identity and distinct units',()=>{
 for(const e of [dew,growth,mission])assert.deepEqual(rewardEvent(e),e);
 assert.notEqual(rewardEventKey(growth),rewardEventKey(mission));
 assert.notEqual(rewardEventKey(dew),rewardEventKey({...dew,learnerId:uid(9)}));
 assert.equal(rewardEventKey(dew),rewardEventKey({...dew,amount:200}));
});
test('reward source, unit, amount and calendar date are strict',()=>{
 for(const bad of [{...dew,amount:21},{...dew,sourceKey:'2026-02-30'},{...dew,unit:'mission_point'},{...growth,amount:2},{...mission,sourceKey:'arbitrary'},{...mission,sourceKind:'other'},{...mission,actor:learnerId}])assert.throws(()=>rewardEvent(bad),TypeError);
 assert.equal(rewardEvent({...dew,sourceKey:'2028-02-29',amount:200}).amount,200);
});
test('reconciliation counts exact duplicates once and keeps units separate',()=>{
 assert.deepEqual(reconcileRewards(learnerId,[dew,mission,growth,{...dew},{...mission}]),{uniqueEvents:3,duplicateEvents:2,totals:{dew:20,garden_growth:1,mission_point:1}});
 assert.deepEqual(reconcileRewards(learnerId,[]),{uniqueEvents:0,duplicateEvents:0,totals:{dew:0,garden_growth:0,mission_point:0}});
});
test('conflicting amounts and cross-learner snapshots fail closed',()=>{
 assert.throws(()=>reconcileRewards(learnerId,[dew,{...dew,amount:200}]),/conflict/);
 assert.throws(()=>reconcileRewards(learnerId,[dew,{...mission,learnerId:uid(9)}]),TypeError);
});
test('bounded reconciliation and mapping input rejects excessive rows',()=>{
 assert.throws(()=>reconcileRewards(learnerId,Array(MAX_RECONCILIATION_ROWS+1).fill(dew)),TypeError);
 assert.throws(()=>resolveReviewedTarget(exerciseVersionId,Array(MAX_RECONCILIATION_ROWS+1).fill(mapping)),TypeError);
});
