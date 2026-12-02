import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceDigest,intakeGrade6} from '../automation/grade6-source-intake.mjs';
const row=()=>({id:'synthetic-1',type:'multiple-choice',question:'<p>Choose the greeting for a new classmate.</p>',options:['Hello','A pencil'],correct_answer:'Hello',explanation:'Lời chào phù hợp khi gặp một bạn mới trong lớp.',explanation_html:'<p>Lời chào phù hợp khi gặp một bạn mới trong lớp.</p>'});
const review=r=>({id:r.id,sha256:sourceDigest(r),decision:'GO_DRAFT_REUSE',rightsReference:'Synthetic original fixture, not real rights evidence',reviewer:'fixture reviewer',sourceKind:'original',objective:{code:'greeting',grade:6,cefr:'A1',skill:'reading',statement:'Recognize a polite greeting.'},conceptCodes:['greeting']});
test('no verified manifest means no draft; changed source invalidates approval',()=>{
 const r=row(),m=review(r);assert.equal(intakeGrade6([r],[]).draft.items.length,0);
 r.correct_answer='A pencil';assert.equal(intakeGrade6([r],[m]).draft.items.length,0);
});
test('explicit exact-source review permits draft only using existing preflight',()=>{
 const r=row(),v=intakeGrade6([r],[review(r)]);assert.equal(v.draft.items.length,1);assert.equal(v.report.publicationAuthorized,false);assert.equal(v.report.preflight.ready,1);assert.ok(!JSON.stringify(v.report).includes('Hello'));
});
test('unsupported markup and types require manual review',()=>{
 const r=row();r.question='<p><u>Important</u></p>';assert.equal(intakeGrade6([r],[review(r)]).report.rows[0].reason,'MANUAL_MARKUP_REVIEW');
 r.type='cloze-choice';assert.equal(intakeGrade6([r],[review(r)]).report.rows[0].reason,'MANUAL_TYPE_REVIEW');
});
test('reviewed grade and duplicate checks remain enforced',()=>{
 const r=row(),m=review(r);m.objective.grade=7;assert.equal(intakeGrade6([r],[m]).report.rows[0].reason,'GRADE6_ONLY');
 const b={...r,id:'synthetic-2'};assert.equal(intakeGrade6([r,b],[review(r),review(b)]).draft.items.length,0);
});
