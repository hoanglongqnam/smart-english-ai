import test from 'node:test';
import assert from 'node:assert/strict';
import {createWritingFeedbackGateway,writingFeedback,writingFixtureFetch} from '../src/modules/studios/writing-feedback.mjs';
const config={provider:'9router-local',model:'fixture/writing-review',apiKey:'synthetic-only',fetcher:writingFixtureFetch};
test('common gateway fixture grounds a rubric hint in exact draft and never assigns a score',async()=>{
 const provider=createWritingFeedbackGateway(config);
 const r=await writingFeedback('I goes to school at seven.',{provider});
 assert.equal(r.source,'fixture');assert.equal(r.note.quote,'I goes');assert.equal(r.note.criterion,'grammar');assert.ok(!Object.hasOwn(r,'score'));
 assert.equal((await writingFeedback('I go to school at seven.',{provider})).note,null);
});
test('reject hallucinated quotes, unknown criteria and extra output',async()=>{
 for(const candidate of [{criterion:'grammar',quote:'invented'},{criterion:'score',quote:'I go'},{criterion:'grammar',quote:'I go',score:100}]){
  const r=await writingFeedback('I go to school.',{provider:async()=>candidate});
  assert.equal(r.source,'fallback');assert.equal(r.note,null);
 }
});
test('disabled, timeout and transport failure preserve checklist and never invent assessment',async()=>{
 assert.equal((await writingFeedback('I go to school.')).source,'checklist');
 let aborted=false;
 const r=await writingFeedback('I go to school.',{timeoutMs:10,provider:(_draft,signal)=>new Promise(()=>signal.addEventListener('abort',()=>{aborted=true}))});
 assert.equal(r.source,'fallback');assert.equal(aborted,true);
 const provider=createWritingFeedbackGateway({...config,fetcher:async()=>new Response('offline',{status:503})});
 assert.equal((await writingFeedback('I go to school.',{provider})).source,'fallback');
 await assert.rejects(writingFeedback(' '.repeat(501)));
});
