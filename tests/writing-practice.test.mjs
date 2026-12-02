import test from 'node:test';
import assert from 'node:assert/strict';
import {writingTasks,reviewWriting} from '../src/modules/studios/writing-practice.mjs';
import {writingStudioLabLearner} from '../src/modules/shared-learning/local-app-mode.mjs';
test('three original tasks exclude private examples and answers',()=>{
 const tasks=writingTasks();assert.equal(tasks.length,3);
 assert.ok(tasks.every(t=>Object.keys(t).length===4));
 assert.ok(!JSON.stringify(tasks).includes('accepted'));
});
test('guided sentence uses shared scorer; mismatch offers a hint not a universal grammar verdict',()=>{
 assert.equal(reviewWriting('guided-sentence','Lan goes to school by bus every day.').matches,true);
 const wrong=reviewWriting('guided-sentence','Lan go to school by bus every day.');assert.equal(wrong.matches,false);assert.match(wrong.feedback,/ngôi thứ ba/);
 assert.equal(reviewWriting('rewrite-sentence','There is a library at my school.').matches,true);
});
test('paragraph gives observable count and checklist, no proficiency score',()=>{
 const r=reviewWriting('short-paragraph','I go to school at seven.');assert.equal(r.wordCount,6);assert.equal(r.withinTarget,false);assert.equal(r.checklist.length,4);assert.ok(!Object.hasOwn(r,'score'));
 assert.equal(reviewWriting('short-paragraph',Array(30).fill('word').join(' ')).withinTarget,true);
});
test('reject invalid tasks, empty and oversized input',()=>{
 for(const [id,response] of [['unknown','hello'],['guided-sentence',' '],['guided-sentence',null],['short-paragraph','a'.repeat(501)]])assert.throws(()=>reviewWriting(id,response));
});
test('Writing lab is opt-in, restricted to loopback and one configured learner',()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const env={ENABLE_WRITING_STUDIO_LAB:'1',WRITING_STUDIO_LAB_LEARNER:id,ENABLE_LEARNING:'1',LEARNING_DB_LOCAL_TEST:'1',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',LEARNING_DB_URL:'postgresql://smart_english_learning_login:local@127.0.0.1:54322/postgres'};
 assert.equal(writingStudioLabLearner(env),id);
 assert.equal(writingStudioLabLearner({...env,VERCEL:'1'}),null);
 assert.equal(writingStudioLabLearner({...env,ENABLE_WRITING_STUDIO_LAB:'0'}),null);
 assert.equal(writingStudioLabLearner({...env,NEXT_PUBLIC_SUPABASE_URL:'https://example.com'}),null);
});
