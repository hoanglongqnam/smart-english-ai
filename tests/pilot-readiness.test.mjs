import test from 'node:test';
import assert from 'node:assert/strict';
import {BUDGETS,evaluatePilotReadiness} from '../automation/pilot-readiness.mjs';
const head='a'.repeat(40),other='b'.repeat(40);
const record=()=>({head,status:'PASS',ref:'synthetic test evidence',reviewer:'fixture reviewer'});
function complete(){
 const reviews=Object.fromEntries(['content-rights','pedagogy','curriculum-alignment','child-privacy-guardian','retention-deletion','accessibility','security-review','backup-restore','rollback','pilot-learning-outcomes','phase09-rewards-review','phase09-daily-fsrs-review'].map(id=>[id,record()]));
 const measurements=Object.fromEntries(Object.entries(BUDGETS).map(([id,value])=>[id,{head,value,ref:'synthetic metric',method:'fixture method',samples:10,kind:id==='activePhoneFps'?'physical-phone-active':id==='sceneBytes'?'production-build':['lcpP75Ms','inpMs','cls'].includes(id)?'representative-field':'representative-pilot-load'}]));
 return {head,ci:{head,runId:1,attempt:1,jobs:['contracts','app','database','release-gate'].map(name=>({name,conclusion:'success'}))},inventory:{...record(),counts:{missions:12,interactions:8,concepts:50,reviewedQuestions:300,worlds:1},skills:['reading','listening','writing','speaking'],originalOrAuthorizedOnly:true,deduplicated:true},measurements,reviews,providers:{mode:'disabled',disabled:record()}};
}
test('CI alone cannot authorize pilot or release',()=>{
 const e=complete(),r=evaluatePilotReadiness({head,ci:e.ci});
 assert.equal(r.decision,'HOLD');assert.equal(r.releaseAuthorized,false);assert.ok(r.blockers.includes('inventory'));assert.ok(r.blockers.includes('metric:activePhoneFps'));
});
test('fully populated synthetic evidence requests operator review, never release',()=>{
 const r=evaluatePilotReadiness(complete());assert.equal(r.decision,'READY_FOR_OPERATOR_REVIEW');assert.deepEqual(r.blockers,[]);assert.equal(r.releaseAuthorized,false);
});
test('wrong SHA, duplicate/skipped CI, content shortage and non-field metrics hold',()=>{
 const e=complete();e.ci.jobs[0].conclusion='skipped';e.inventory.counts.reviewedQuestions=299;e.measurements.activePhoneFps.kind='desktop-emulation';e.measurements.lcpP75Ms.kind='lab';e.measurements.sceneBytes.value=3000001;e.reviews.pedagogy.head=other;
 const r=evaluatePilotReadiness(e);
 for(const id of ['exact-ci','inventory','metric:activePhoneFps','metric:lcpP75Ms','metric:sceneBytes','pedagogy'])assert.ok(r.blockers.includes(id));
});
test('provider feature flags do not waive actual privacy and quota evidence',()=>{
 const e=complete();e.providers={mode:'approved',privacy:record()};assert.ok(evaluatePilotReadiness(e).blockers.includes('provider-boundary'));
 e.providers={mode:'approved',privacy:record(),durableQuota:record(),fallback:record(),liveVerification:record()};assert.ok(!evaluatePilotReadiness(e).blockers.includes('provider-boundary'));
});
test('missing evidence remains unknown and malformed head fails closed',()=>{
 assert.throws(()=>evaluatePilotReadiness({head:'latest'}));
 const e=complete();e.measurements.apiReadP95Ms.value=NaN;delete e.reviews.rollback;
 assert.ok(evaluatePilotReadiness(e).blockers.includes('metric:apiReadP95Ms'));
 assert.ok(evaluatePilotReadiness(e).blockers.includes('rollback'));
});
