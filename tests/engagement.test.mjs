import test from 'node:test';
import assert from 'node:assert/strict';
import {practiceSets,practiceFeedback} from '../src/modules/engagement/practice.mjs';
import {engagementProjection} from '../src/modules/engagement/projection.mjs';
test('arena and mini game use the shared server scoring engine and private keys',()=>{
 const sets=practiceSets();assert.equal(sets.length,2);
 for(const set of sets){
  assert.equal(set.items.length,3);
  for(const [i,item] of set.items.entries()){
   assert.equal(Object.hasOwn(item,'correctOptionId'),false);
   assert.equal(practiceFeedback(set.id,item.id,'option-'+(i+1)).correct,true);
   assert.equal(practiceFeedback(set.id,item.id,'option-'+((i+1)%3+1)).correct,false);
   assert.throws(()=>practiceFeedback(set.id,item.id,'forged'));
  }
 }
 assert.throws(()=>practiceFeedback('arena','game-thanks','option-1'));
});
test('daily status and rewards come only from existing server projections',()=>{
 const state={day:'2026-12-01',checkedIn:true,available:true,session:{completed:false},dew:3,streak:2,wateredDays:1};
 const journey={kind:'missions',progress:{total:3,completed:2,inProgress:1,next:null},evidence:null};
 const r=engagementProjection(journey,{ok:true,state});
 assert.equal(r.daily.reviewCompleted,false);assert.equal(r.daily.checkedIn,true);
 assert.equal(r.missions.completed,2);assert.equal(r.rewards.dew,3);
 assert.deepEqual(engagementProjection(null,{ok:false,error:'offline'}),{missions:null,evidence:null,reading:null,daily:null,rewards:null});
 assert.equal(engagementProjection(journey,{ok:true,state:{...state,day:'unknown'}}).daily,null);
});
