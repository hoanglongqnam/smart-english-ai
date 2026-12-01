import test from 'node:test';
import assert from 'node:assert/strict';
import {companionLessons,guide,createLabQuota} from '../src/modules/companion/guided.mjs';
import {companionLabLearner} from '../src/modules/shared-learning/local-app-mode.mjs';
test('progressive guide hides examples in learner catalog and early hints',async()=>{
 assert.equal(companionLessons().length,2);
 assert.ok(companionLessons().every(x=>!Object.hasOwn(x,'example')));
 assert.equal((await guide({lessonId:'daily-routine',stage:1})).kind,'hint');
 assert.equal((await guide({lessonId:'daily-routine',stage:3})).kind,'example');
 await assert.rejects(guide({lessonId:'unknown',stage:1}));
 await assert.rejects(guide({lessonId:'daily-routine',stage:4}));
});
test('only reviewed hint selection allowed; invalid provider and timeout fall back',async()=>{
 const base={lessonId:'daily-routine',stage:1};
 assert.equal((await guide({...base,provider:async()=>1})).source,'selected');
 assert.equal((await guide({...base,provider:async()=>'<script>'})).source,'fallback');
 assert.equal((await guide({...base,provider:async()=>{throw Error('offline')}})).source,'fallback');
 let aborted=false;
 const r=await guide({...base,timeoutMs:10,provider:(_request,signal)=>new Promise(()=>signal.addEventListener('abort',()=>{aborted=true}))});
 assert.equal(r.source,'fallback');assert.equal(aborted,true);
});
test('bounded process-local quota resets and never mixes learners',()=>{
 let now=0;const take=createLabQuota({limit:2,windowMs:60,maxKeys:2,clock:()=>now});
 assert.equal(take('a'),true);assert.equal(take('a'),true);assert.equal(take('a'),false);assert.equal(take('b'),true);assert.equal(take('c'),false);
 now=60;assert.equal(take('c'),true);assert.equal(take('a'),true);
});
test('companion is disabled by default and on hosted endpoints',()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const env={ENABLE_COMPANION_LAB:'1',COMPANION_LAB_LEARNER:id,ENABLE_LEARNING:'1',LEARNING_DB_LOCAL_TEST:'1',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',LEARNING_DB_URL:'postgresql://smart_english_learning_login:local@127.0.0.1:54322/postgres'};
 assert.equal(companionLabLearner(env),id);assert.equal(companionLabLearner({...env,VERCEL:'1'}),null);assert.equal(companionLabLearner({...env,ENABLE_COMPANION_LAB:'0'}),null);
});
