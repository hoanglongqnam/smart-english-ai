import test from 'node:test';
import assert from 'node:assert/strict';
import {speakingTasks} from '../src/modules/studios/speaking-practice.mjs';
import {speakingStudioLabLearner} from '../src/modules/shared-learning/local-app-mode.mjs';
test('original speaking exercises expose model and self-check, no automated score',()=>{
 assert.deepEqual(speakingTasks.map(t=>t.id),['shadowing','roleplay']);
 assert.ok(speakingTasks.every(t=>t.model.length>10&&t.checklist.length===3&&!Object.hasOwn(t,'score')));
});
test('speaking lab is opt-in and limited to local synthetic learner',()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const env={ENABLE_SPEAKING_STUDIO_LAB:'1',SPEAKING_STUDIO_LAB_LEARNER:id,ENABLE_LEARNING:'1',LEARNING_DB_LOCAL_TEST:'1',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',LEARNING_DB_URL:'postgresql://smart_english_learning_login:local@127.0.0.1:54322/postgres'};
 assert.equal(speakingStudioLabLearner(env),id);
 assert.equal(speakingStudioLabLearner({...env,VERCEL:'1'}),null);
 assert.equal(speakingStudioLabLearner({...env,ENABLE_SPEAKING_STUDIO_LAB:'0'}),null);
 assert.equal(speakingStudioLabLearner({...env,NEXT_PUBLIC_SUPABASE_URL:'https://example.com'}),null);
});
