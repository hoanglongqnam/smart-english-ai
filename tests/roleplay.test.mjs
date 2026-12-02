import test from 'node:test';
import assert from 'node:assert/strict';
import {roleplayScenes,roleplayTurn,createRoleplayGateway} from '../src/modules/companion/roleplay.mjs';
const request={sceneId:'library',turn:0,utterance:'Could you show me some books?'};
test('two original scenes, bounded three-turn free-text participation, no score',async()=>{
 assert.equal(roleplayScenes().length,2);
 for(const scene of roleplayScenes()){
  assert.equal(scene.hints.length,3);
  for(let turn=0;turn<3;turn++){
   const r=await roleplayTurn({sceneId:scene.id,turn,utterance:'A different way to express myself.'});
   assert.equal(r.done,turn===2);assert.equal(r.source,'scripted');assert.ok(!Object.hasOwn(r,'score'));
  }
 }
 for(const changes of [{turn:3},{turn:-1},{sceneId:'unknown'},{utterance:' '},{utterance:'a'.repeat(301)}])await assert.rejects(roleplayTurn({...request,...changes}));
});
test('shared gateway can only select authored replies, never inject generated text',async()=>{
 const provider=createRoleplayGateway({provider:'9router-local',model:'fixture/roleplay',apiKey:'synthetic',fetcher:async(_url,init)=>{
  const payload=JSON.parse(init.body);
  assert.equal(payload.max_tokens,32);assert.equal(JSON.parse(payload.messages[1].content).utterance,request.utterance);
  assert.equal(JSON.parse(payload.messages[1].content).options.length,2);
  return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:'1'}}]}),{headers:{'Content-Type':'application/json'}});
 }});
 const r=await roleplayTurn({...request,provider});assert.equal(r.source,'fixture');assert.match(r.reply,/Our books/);
 for(const invalid of ['free text',2,null])assert.equal((await roleplayTurn({...request,provider:async()=>invalid})).source,'fallback');
});
test('provider failure and timeout abort to reviewed scripted line',async()=>{
 const expected=(await roleplayTurn(request)).reply;
 let aborted=false;
 const r=await roleplayTurn({...request,timeoutMs:10,provider:(_request,signal)=>new Promise(()=>signal.addEventListener('abort',()=>{aborted=true}))});
 assert.equal(r.source,'fallback');assert.equal(r.reply,expected);assert.equal(aborted,true);
 assert.equal((await roleplayTurn({...request,provider:async()=>{throw Error('offline')}})).reply,expected);
});
