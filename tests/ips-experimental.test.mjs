import test from 'node:test';
import assert from 'node:assert/strict';
import {describeExperimentalIps} from '../src/modules/mastery/ips-experimental.mjs';
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const scope={learnerId:uid(1),objectiveId:uid(2)};
const row=(n,exercise,support,correct)=>({attemptId:uid(n),learnerId:scope.learnerId,objectiveId:scope.objectiveId,exerciseVersionId:uid(exercise),support,correct});
test('empty evidence remains unknown and uncalibrated',()=>{
 const r=describeExperimentalIps([],scope);
 assert.equal(r.evidenceStatus,'no-evidence');assert.equal(r.uncertainty,'unquantified');
 for(const key of ['proficiency','mastery','transfer'])assert.equal(r[key],'unknown');
 assert.equal(r.calibration,'not-performed');assert.equal(r.permittedUse,'lab-research-only');
 assert.equal(r.evidence.distinctIndependentExerciseVersions,0);
 assert.equal(Object.hasOwn(r,'score'),false);assert.equal(Object.hasOwn(r,'cefr'),false);
});
test('scope, support and exercise coverage are separated without proficiency inference',()=>{
 const rows=[row(3,8,'independent',true),row(4,8,'independent',false),row(5,9,'hinted',true),row(6,10,'assisted',false)];
 const r=describeExperimentalIps(rows,scope);
 assert.deepEqual(r.evidence,{uniqueAttempts:4,independent:2,hinted:1,assisted:1,independentCorrect:1,independentIncorrect:1,distinctIndependentExerciseVersions:1});
 assert.equal(r.evidenceStatus,'independent-practice-evidence');assert.equal(r.transfer,'unknown');
 assert.deepEqual(describeExperimentalIps([...rows].reverse(),scope),r);
 assert.deepEqual(describeExperimentalIps([...rows,rows[0]],scope),r);
});
test('supported-only observations never become independent evidence',()=>{
 const r=describeExperimentalIps([row(3,8,'hinted',true)],scope);
 assert.equal(r.evidenceStatus,'supported-evidence-only');assert.equal(r.evidence.independent,0);
 assert.equal(r.evidence.distinctIndependentExerciseVersions,0);assert.equal(r.mastery,'unknown');
});
test('foreign scope and conflicting replay are rejected',()=>{
 const a=row(3,8,'independent',true);
 assert.throws(()=>describeExperimentalIps([{...a,learnerId:uid(11)}],scope),TypeError);
 assert.throws(()=>describeExperimentalIps([{...a,objectiveId:uid(11)}],scope),TypeError);
 assert.throws(()=>describeExperimentalIps([a,{...a,correct:false}],scope),/conflicting/);
 assert.throws(()=>describeExperimentalIps([{...a,score:99}],scope),TypeError);
});
