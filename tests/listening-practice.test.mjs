import test from 'node:test';
import assert from 'node:assert/strict';
import {listeningPracticeQuestions,gradeListeningPractice} from '../src/modules/studios/listening-practice.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('sample audio exists and matches generated original fixture',()=>{
 const audio=readFileSync(new URL('../public/listening-lab/meeting.ogg',import.meta.url));
 assert.equal(audio.subarray(0,4).toString(),'OggS');
 assert.equal(createHash('sha256').update(audio).digest('hex'),'89f892b2f8bf0ccc4e25f4a9a1321dfefd762121aa28ea41d230f611ec3f4866');
});
test('three learner questions do not disclose keys or transcript',()=>{
 const q=listeningPracticeQuestions();
 assert.equal(q.length,3);
 assert.ok(!JSON.stringify(q).includes('correctOptionId'));
 assert.ok(!JSON.stringify(q).includes('Meet me at'));
 q[0].options[0].label='changed';
 assert.equal(listeningPracticeQuestions()[0].options[0].label,'At the library');
});
test('shared scorer returns correct results and Vietnamese explanations',()=>{
 const full=gradeListeningPractice(['option-1','option-2','option-3']);
 assert.equal(full.score,3);assert.equal(full.total,3);assert.ok(full.results.every(r=>r.correct&&r.explanation));
 assert.match(full.transcript,/at nine/);
 assert.equal(gradeListeningPractice(['option-2','option-2','option-1']).score,1);
});
test('reject missing, invalid and excess responses',()=>{
 for(const answers of [null,[],['option-1','option-2'],['option-1','option-2','option-4'],['option-1','option-2','option-3','option-1']])assert.throws(()=>gradeListeningPractice(answers));
});
