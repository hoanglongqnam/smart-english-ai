import test from 'node:test';
import assert from 'node:assert/strict';
import {readingActivity,summarizeReadingEvidence,READING_RUBRIC_VERSION} from '../src/modules/studios/reading-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
// Original synthetic examples, not imported material or an approved bank.
// UUIDs simulate trusted catalog projections only; never publish these IDs.
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const publicationId=id(1),objectiveId=id(2),learnerId=id(3);
const passage='Lan plans to read at the library. A sign says it opens at nine. She arrives at eight thirty and waits under a tree.';
const objective={code:'reading-library',grade:6,cefr:'A1',skill:'reading',statement:'Understand information and simple contextual meanings in a short passage.'};
const choices=(code,prompt,a,b)=>({id:code,version:1,type:'single-choice',taskKind:'reading-comprehension',prompt,options:[{id:'option-a',label:a},{id:'option-b',label:b}]});
const exercises=[
 choices('literal-library','When does the library open?','At nine','At eight'),
 choices('inference-library','Why does Lan wait?','The library is not open yet','She wants to go home'),
 choices('vocabulary-library','What does the word “arrives” mean here?','Gets to a place','Leaves a place')
];
const dimensions=['literal','inference','vocabulary_context'];
const record=i=>({exerciseVersionId:id(10+i),publicationId,objectiveId,objective,exercise:exercises[i],
 rubric:{version:READING_RUBRIC_VERSION,dimension:dimensions[i],criterion:['Find the stated opening time.','Use arrival and opening times to infer the reason for waiting.','Recognize the contextual meaning of arrives.'][i],recallIntent:i===2?'single-vocabulary':'none'},
 reviewId:id(20+i),rightsReview:{revisionId:publicationId,dimension:'rights'}});
const mapping={exerciseVersionId:id(12),reviewId:id(40),target:{kind:'vocabulary',entryId:id(41),version:1}};
const activities=()=>[0,1,2].map(i=>readingActivity(record(i),[mapping]));
test('original synthetic reading uses one existing scoring path and no answer key in activity',()=>{
 assert.ok(passage.includes('opens at nine'));
 for(const a of activities()){
  const e=a.exercise,key={exerciseId:e.id,version:e.version,type:e.type,correctOptionId:'option-a'};
  assert.equal(scoreExercise(e,key,'option-a').correct,true);
  assert.equal(scoreExercise(e,key,'option-b').correct,false);
  assert.ok(!Object.hasOwn(a.exercise,'answerKey'));
  assert.ok(!Object.hasOwn(a.exercise,'passage'));
 }
});
test('only explicit reviewed single-word contextual task can propose a canonical recall target',()=>{
 const [literal,inference,vocab]=activities();
 assert.equal(literal.recallTarget,null);assert.equal(inference.recallTarget,null);
 assert.deepEqual(vocab.recallTarget,mapping.target);
 assert.throws(()=>readingActivity(record(2),[]),/reviewed vocabulary mapping required/);
 assert.throws(()=>readingActivity(record(2),[mapping,mapping]),/ambiguous/);
 assert.throws(()=>readingActivity(record(0),[{...mapping,exerciseVersionId:id(10)}]),/conflicts/);
 assert.throws(()=>readingActivity({...record(0),rubric:{...record(0).rubric,recallIntent:'single-vocabulary'}},[mapping]));
});
test('reject missing provenance fields, wrong objective skill, embedded key or unexpected fields',()=>{
 const r=record(0);
 for(const patch of [{publicationId:'draft'},{rightsReview:{revisionId:id(99),dimension:'rights'}},{rightsReview:{revisionId:publicationId,dimension:'pedagogy'}},{objective:{...objective,skill:'writing'}},{exercise:{...r.exercise,answerKey:'option-a'}},{approved:true},{rubric:{...r.rubric,dimension:'proficiency'}}])assert.throws(()=>readingActivity({...r,...patch},[]));
});
test('reuse open cloze and gapped text without single-word FSRS attribution',()=>{
 const r=record(2);
 const e={id:'open-library',version:1,type:'multi-blank',taskKind:'open-cloze',prompt:'Lan ___ at eight thirty and ___ under a tree.',options:[]};
 const metadata={...r,exercise:e,rubric:{...r.rubric,recallIntent:'none'}};
 assert.equal(readingActivity(metadata,[]).recallTarget,null);
 assert.throws(()=>readingActivity({...metadata,rubric:r.rubric},[mapping]));
 const gaps={id:'gaps-library',version:1,type:'gapped-text',prompt:'Lan is early. ___ She waits. ___',options:[{id:'item-a',label:'The library is closed.'},{id:'item-b',label:'Then the library opens.'},{id:'item-c',label:'She swims.'}]};
 assert.equal(readingActivity({...record(1),exercise:gaps},[]).recallTarget,null);
});
const evidence=(n,i,support,correct)=>({attemptId:id(n),learnerId,objectiveId,exerciseVersionId:id(10+i),support,correct});
const scope=()=>({learnerId,objectiveId,activities:activities()});
test('rubric evidence separates independent, hinted and assisted; replay is deduplicated',()=>{
 const a=evidence(50,0,'independent',true),b=evidence(51,1,'hinted',true),c=evidence(52,2,'assisted',true),d=evidence(53,2,'independent',false);
 const s=summarizeReadingEvidence([a,b,c,d,a],scope());
 assert.equal(s.overall.uniqueAttempts,4);
 assert.equal(s.dimensions.literal.counts.independentCorrect,1);
 assert.equal(s.dimensions.inference.counts.independent,0);
 assert.equal(s.dimensions.inference.status,'supported-evidence-only');
 assert.equal(s.dimensions.vocabulary_context.counts.assisted,1);
 assert.equal(s.dimensions.vocabulary_context.counts.independentIncorrect,1);
 assert.equal(s.mastery,'unknown');assert.equal(s.transfer,'unknown');assert.equal(s.cefrEstimate,null);
});
test('empty, wrong owner, wrong objective, unknown exercise, duplicate rubric and inconsistent replay',()=>{
 assert.equal(summarizeReadingEvidence([],scope()).overall.status,'no-evidence');
 const a=evidence(50,0,'independent',true);
 for(const patch of [{learnerId:id(99)},{objectiveId:id(99)},{exerciseVersionId:id(99)},{support:'automatic'}])assert.throws(()=>summarizeReadingEvidence([{...a,...patch}],scope()));
 assert.throws(()=>summarizeReadingEvidence([a,{...a,correct:false}],scope()));
 const s=scope();assert.throws(()=>summarizeReadingEvidence([a],{...s,activities:[...s.activities,s.activities[0]]}));
});
