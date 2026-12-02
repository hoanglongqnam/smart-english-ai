import test from 'node:test';
import assert from 'node:assert/strict';
import {createHintGateway,MAX_HINT_TOKENS} from '../src/modules/companion/gateway.mjs';
import {guide} from '../src/modules/companion/guided.mjs';
const config={provider:'openrouter',model:'fixture/low-cost',apiKey:'synthetic-key'};
const request={lessonId:'daily-routine',stage:1,hints:['hint a','hint b']};
const json=(content='1',finish='stop')=>new Response(JSON.stringify({choices:[{finish_reason:finish,message:{content}}]}),{headers:{'Content-Type':'application/json'}});
test('server configured exact endpoint, bounded tokens, no learner identity or free text',async()=>{
 for(const [provider,url] of [['openrouter','https://openrouter.ai/api/v1/chat/completions'],['9router-cloud','https://9router.com/v1/chat/completions'],['9router-local','http://127.0.0.1:20128/v1/chat/completions']]){
  const gateway=createHintGateway({...config,provider,fetcher:async(target,init)=>{
   assert.equal(target,url);assert.equal(init.redirect,'error');assert.equal(init.method,'POST');
   assert.equal(init.headers.Authorization,'Bearer synthetic-key');
   const payload=JSON.parse(init.body);assert.equal(payload.model,config.model);assert.equal(payload.max_tokens,MAX_HINT_TOKENS);assert.equal(payload.stream,false);
   assert.deepEqual(JSON.parse(payload.messages[1].content),request);
   assert.ok(!Object.hasOwn(payload,'user'));return json();
  }});
  assert.equal(await gateway(request,new AbortController().signal),1);
 }
});
test('invalid provider/model/key or arbitrary learner fields denied',async()=>{
 for(const overrides of [{provider:'https://example.com'},{model:''},{apiKey:'bad\nkey'}])assert.throws(()=>createHintGateway({...config,...overrides}));
 const gateway=createHintGateway({...config,fetcher:async()=>{throw Error('must not send')}});
 await assert.rejects(gateway({...request,learnerId:'private'},new AbortController().signal),/invalid hint request/);
});
test('non-JSON, 429, truncated, untrusted text and oversized replies fall back',async()=>{
 for(const factory of [()=>new Response('offline',{status:429}),()=>new Response('data: 1',{headers:{'Content-Type':'text/event-stream'}}),()=>json('1','length'),()=>json('answer'),()=>json('1'.repeat(17000))]){
  const provider=createHintGateway({...config,fetcher:async()=>factory()});
  const result=await guide({lessonId:'daily-routine',stage:1,provider});
  assert.equal(result.source,'fallback');
 }
});
test('timeout aborts transport and uses approved fallback without retry',async()=>{
 let calls=0,aborted=false;
 const provider=createHintGateway({...config,fetcher:async(_url,init)=>{calls++;return new Promise(()=>init.signal.addEventListener('abort',()=>{aborted=true}));}});
 const result=await guide({lessonId:'daily-routine',stage:1,provider,timeoutMs:10});
 assert.equal(result.source,'fallback');assert.equal(calls,1);assert.equal(aborted,true);
});
