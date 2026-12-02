import test from 'node:test';
import assert from 'node:assert/strict';
import {listeningActivity,listeningSupport,summarizeListeningEvidence,LISTENING_RUBRIC_VERSION} from '../src/modules/studios/listening-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const publicationId=id(1),objectiveId=id(2),learnerId=id(3),revisionId=id(4);
const objective={code:'listen-meeting',grade:6,cefr:'A1',skill:'listening',statement:'Understand the purpose and details of a simple spoken message.'};
// Original synthetic prompts; no audio recording, transcript or published bank.
const dimensions=['gist','detail','inference'];
const record=i=>({exerciseVersionId:id(10+i),publicationId,objectiveId,objective,
 exercise:{id:'listen-task-'+i,version:1,type:'single-choice',
 prompt:['What is the message about?','When is the meeting?','Why should the listener arrive early?'][i],
 options:[{id:'option-a',label:'Choice A'},{id:'option-b',label:'Choice B'}]},
 audio:{revisionId,publicationId,durationMs:18000},
 rubric:{version:LISTENING_RUBRIC_VERSION,dimension:dimensions[i],criterion:'Select a response supported by the audio.'},
 reviewId:id(20+i),rightsReview:{reviewId:id(30),revisionId,dimension:'rights'}});
const activities=()=>dimensions.map((_,i)=>listeningActivity(record(i)));
const scope=()=>({learnerId,objectiveId,activities:activities()});
const evidence=(n,i,support,correct)=>({attemptId:id(n),learnerId,objectiveId,exerciseVersionId:id(10+i),support,correct});

test('listening metadata uses existing private-key scoring contract, not a new scorer',()=>{
 for(const a of activities()){
  const e=a.exercise,key={exerciseId:e.id,version:e.version,type:e.type,correctOptionId:'option-a'};
  assert.equal(scoreExercise(e,key,'option-a').correct,true);
  assert.equal(scoreExercise(e,key,'option-b').correct,false);
  assert.ok(Object.isFrozen(a.audio));
  assert.ok(!JSON.stringify(a).includes('correctOptionId'));
 }
});
test('reject wrong skill, unsupported task and unbound audio/review versions',()=>{
 const r=record(0);
 for(const patch of [
  {objective:{...objective,skill:'reading'}},
  {exercise:{...r.exercise,taskKind:'reading-comprehension'}},
  {audio:{...r.audio,publicationId:id(99)}},
  {audio:{...r.audio,revisionId:'draft'}},
  {rightsReview:{...r.rightsReview,revisionId:id(99)}},
  {rightsReview:{...r.rightsReview,dimension:'pedagogy'}},
  {reviewId:null},
  {rubric:{...r.rubric,dimension:'mastery'}}
 ])assert.throws(()=>listeningActivity({...r,...patch}));
});
test('reject unexpected keys, transcript, URL and invalid duration',()=>{
 const r=record(0);
 for(const audio of [{...r.audio,url:'https://example.invalid/a.mp3'},{...r.audio,transcript:'text'},...[-1,0,1.5,300001,NaN].map(durationMs=>({...r.audio,durationMs}))])
  assert.throws(()=>listeningActivity({...r,audio}));
 assert.throws(()=>listeningActivity({...r,exercise:{...r.exercise,answerKey:'option-a'}}));
 assert.throws(()=>listeningActivity({...r,approved:true}));
});
test('true/false reuses the existing variant constraints',()=>{
 const r=record(0),exercise={...r.exercise,taskKind:'true-false',options:[{id:'true',label:'True'},{id:'false',label:'False'}]};
 assert.equal(listeningActivity({...r,exercise}).exercise.taskKind,'true-false');
 assert.throws(()=>listeningActivity({...r,exercise:{...exercise,options:r.exercise.options}}));
});
test('transcript exposure never upgrades or preserves independent evidence',()=>{
 for(const support of ['independent','hinted','assisted']){
  assert.equal(listeningSupport({support,transcriptExposed:true}),'assisted');
  assert.equal(listeningSupport({support,transcriptExposed:false}),support);
 }
 assert.throws(()=>listeningSupport({support:'independent'}));
 assert.throws(()=>listeningSupport({support:'independent',transcriptExposed:'false'}));
 assert.throws(()=>listeningSupport({support:'unknown',transcriptExposed:true}));
});
test('shared evidence separates rubric and support, deduplicates replay and avoids proficiency claims',()=>{
 const a=evidence(50,0,'independent',true),b=evidence(51,1,'hinted',true),c=evidence(52,2,listeningSupport({support:'independent',transcriptExposed:true}),true);
 const s=summarizeListeningEvidence([a,b,c,a],scope());
 assert.equal(s.overall.uniqueAttempts,3);
 assert.equal(s.dimensions.gist.counts.independentCorrect,1);
 assert.equal(s.dimensions.detail.status,'supported-evidence-only');
 assert.equal(s.dimensions.inference.counts.assisted,1);
 assert.equal(s.dimensions.inference.counts.independent,0);
 assert.equal(s.mastery,'unknown');assert.equal(s.transfer,'unknown');assert.equal(s.cefrEstimate,null);
});
test('reject out-of-scope and conflicting evidence or ambiguous classification',()=>{
 const a=evidence(50,0,'independent',true),s=scope();
 for(const patch of [{learnerId:id(99)},{objectiveId:id(99)},{exerciseVersionId:id(99)},{support:'automatic'}])
  assert.throws(()=>summarizeListeningEvidence([{...a,...patch}],s));
 assert.throws(()=>summarizeListeningEvidence([a,{...a,correct:false}],s));
 assert.throws(()=>summarizeListeningEvidence([a],{...s,activities:[...s.activities,s.activities[0]]}));
 assert.throws(()=>summarizeListeningEvidence([a],{...s,activities:[{...s.activities[0],objective:{...objective,skill:'reading'}}]}));
 assert.equal(summarizeListeningEvidence([],s).overall.status,'no-evidence');
});
