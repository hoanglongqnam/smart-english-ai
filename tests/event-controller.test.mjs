import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validSignature,eventAllowed,decisionKey,claim,makeServer} from '../automation/event-controller.mjs';
import {inspect} from '../automation/controller.mjs';
const secret='a'.repeat(40);
const head='b'.repeat(40);
const payload={action:'completed',repository:{id:1477610146,full_name:'hoanglongqnam/smart-english-ai'},workflow_run:{head_repository:{id:1477610146},workflow_id:435492867,name:'Smart English CI',event:'pull_request',head_branch:'feat/learning-slice-batch-01',status:'completed',head_sha:head,id:123,run_attempt:1,pull_requests:[{number:6}]}};
const raw=Buffer.from(JSON.stringify(payload));
const sig='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
test('HMAC authenticates raw bytes and rejects altered payload or secret',()=>{
 assert.equal(validSignature(raw,sig,secret),true);
 for(const value of [null,'sha256=abc',sig.toUpperCase()])assert.equal(validSignature(raw,value,secret),false);
 assert.equal(validSignature(Buffer.concat([raw,Buffer.from(' ')]),sig,secret),false);
 assert.equal(validSignature(raw,sig,'short'),false);
});
test('only completed exact repository workflow and PR events wake',()=>{
 assert.equal(eventAllowed('workflow_run',payload),true);
 for(const patch of [{head_branch:'main'},{workflow_id:9},{head_repository:{id:1}},{pull_requests:[{number:7}]},{status:'in_progress'},{run_attempt:0},{head_sha:'bad'}])assert.equal(eventAllowed('workflow_run',{...payload,workflow_run:{...payload.workflow_run,...patch}}),false);
 assert.equal(eventAllowed('push',payload),false);
 assert.equal(eventAllowed('workflow_run',{...payload,action:'requested'}),false);
});
test('HTTP receiver ignores invalid signature and wakes for verified event',async()=>{
 let n=0;const server=makeServer(secret,()=>{n++;});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const url='http://127.0.0.1:'+server.address().port+'/github/ci';
  const send=signature=>fetch(url,{method:'POST',headers:{'x-hub-signature-256':signature,'x-github-event':'workflow_run'},body:raw});
  assert.equal((await send('sha256='+'0'.repeat(64))).status,401);
  assert.equal(n,0);assert.equal((await send(sig)).status,202);assert.equal(n,1);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
test('durable claim deduplicates concurrent dispatches',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dev-controller-'));
 const d={action:'ADVANCE',head,ciRunId:123,attempt:1};
 try{
  const result=await Promise.all(Array.from({length:8},()=>claim(dir,d)));
  assert.equal(result.filter(Boolean).length,1);
  assert.equal(await claim(dir,{...d,attempt:2}),true);
  assert.throws(()=>decisionKey({...d,head:'../../bad'}));
  assert.throws(()=>decisionKey({...d,action:'HOLD'}));
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('remote inspector reads exact head state and stops on a changed ref',async()=>{
 const state={schemaVersion:1,repository:'hoanglongqnam/smart-english-ai',branch:'feat/learning-slice-batch-01',pullRequest:6,batch:'01',mode:'lab-only',maxFixes:3,completed:[],active:{id:'a',status:'candidate',fixes:0},queue:[{id:'b',scope:'next'}],hold:null};
 let reads=0;
 const pr={number:6,head:{sha:head,ref:state.branch,repo:{full_name:state.repository}},base:{ref:'main'},state:'open',draft:true,mergeable:true};
 const request=async path=>{
  if(path.endsWith('/pulls/6'))return ++reads===1?pr:{...pr,head:{...pr.head,sha:'c'.repeat(40)}};
  if(path.includes('/contents/')){assert.ok(path.endsWith('?ref='+head));return {encoding:'base64',content:Buffer.from(JSON.stringify(state)).toString('base64')};}
  return {total_count:0,workflow_runs:[]};
 };
 await assert.rejects(inspect('fake',request),/PR head changed/);
});
