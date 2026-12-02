import test from 'node:test';
import assert from 'node:assert/strict';
import {preflightDraftPack,draftFingerprint} from '../automation/content-preflight.mjs';
const item=()=>({objective:{code:'test-objective',grade:6,cefr:'A1',skill:'reading',statement:'Recognize a simple phrase.'},conceptCodes:['test-concept'],exercise:{id:'fixture-example',version:1,type:'single-choice',prompt:'Choose the greeting.',options:[{id:'aa',label:'Hello'},{id:'bb',label:'A chair'}]},answerKey:{exerciseId:'fixture-example',version:1,type:'single-choice',correctOptionId:'aa'},exampleCorrectResponse:'aa',explanationVi:'Câu chào hỏi.',passage:'',source:{kind:'original',reference:'Synthetic test fixture'},status:'draft'});
const pack=(...items)=>({schemaVersion:1,items});
test('valid draft is only eligible for independent review; never emits keys',()=>{
 const r=preflightDraftPack(pack(item()));assert.equal(r.ready,1);assert.equal(r.publicationAuthorized,false);assert.equal(r.coverage.concepts,1);
 assert.ok(!JSON.stringify(r).includes('correctOptionId'));assert.ok(!JSON.stringify(r).includes('Hello'));
});
test('same content with new identity and reordered choices is detected',()=>{
 const a=item(),b=item();b.exercise.id='fixture-other';b.answerKey.exerciseId=b.exercise.id;b.exercise.options.reverse();
 const r=preflightDraftPack(pack(a,b));assert.equal(r.ready,1);assert.ok(r.rows[1].errors.includes('DUPLICATE_CONTENT'));
 assert.equal(preflightDraftPack(pack(a),[draftFingerprint(a.exercise)]).held,1);
});
test('reject key mismatch, unsupported source, duplicate options and fabricated approval',()=>{
 const a=item();a.answerKey.correctOptionId='bb';a.source.kind='legacy';a.status='published';a.exercise.options[1].label='hello';
 const r=preflightDraftPack(pack(a));for(const e of ['INVALID_KEY_OR_EXAMPLE','SOURCE_REVIEW_REQUIRED','DUPLICATE_OPTIONS','DRAFT_ONLY'])assert.ok(r.rows[0].errors.includes(e));
});
test('short answer reuses canonical scorer',()=>{
 const a=item();a.exercise={id:'fixture-short',version:1,type:'short-answer',prompt:'Write a greeting.',options:[]};a.answerKey={exerciseId:'fixture-short',version:1,type:'short-answer',acceptedAnswers:['Hello']};a.exampleCorrectResponse=' hello ';assert.equal(preflightDraftPack(pack(a)).ready,1);
});
