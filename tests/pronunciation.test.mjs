import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePronunciation,validatePcmWave} from '../src/modules/studios/pronunciation.mjs';
import {createPronunciationGateway,assessWithFallback} from '../src/modules/studios/pronunciation-gateway.mjs';
import {sampleReference,sampleResponse} from '../src/modules/studios/pronunciation-fixture.mjs';
function wav(){const b=Buffer.alloc(32044);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b}
test('fixture preserves provider scores and missing values, never invents phoneme scores',()=>{
 const r=parsePronunciation(sampleResponse,sampleReference);
 assert.equal(r.accuracy,82);assert.equal(r.prosody,null);assert.equal(r.words[1].accuracy,64);assert.equal(r.words[1].phonemes[0].accuracy,64);
 assert.throws(()=>parsePronunciation({RecognitionStatus:'NoMatch'},sampleReference));
 assert.throws(()=>parsePronunciation({RecognitionStatus:'Success',NBest:[{Words:[{Word:'I'}]}]},sampleReference));
 const mismatch=structuredClone(sampleResponse);mismatch.NBest[0].Words[1].Word='different';
 assert.equal(parsePronunciation(mismatch,sampleReference).words[1].accuracy,null);
});
test('strict canonical wav metadata and duration',()=>{
 const b=wav();assert.equal(validatePcmWave(b),true);
 b.writeUInt32LE(44100,24);assert.equal(validatePcmWave(b),false);
 assert.equal(validatePcmWave(Buffer.alloc(44)),false);
});
test('transport binds authored shadowing reference and checks response without real network',async()=>{
 const provider=createPronunciationGateway({region:'eastus',key:'fixture-only',fetcher:async(url,init)=>{
  assert.equal(new URL(url).hostname,'eastus.stt.speech.microsoft.com');assert.equal(init.redirect,'error');
  assert.equal(JSON.parse(Buffer.from(init.headers['Pronunciation-Assessment'],'base64')).ReferenceText,sampleReference);
  assert.equal(init.headers['Content-Type'],'audio/wav; codecs=audio/pcm; samplerate=16000');
  return new Response(JSON.stringify(sampleResponse),{headers:{'Content-Type':'application/json'}});
 }});
 const r=await assessWithFallback(provider,{taskId:'shadowing',bytes:wav()});assert.equal(r.status,'available');assert.equal(r.result.accuracy,82);
 assert.equal((await assessWithFallback(provider,{taskId:'roleplay',bytes:wav()})).status,'unavailable');
});
test('timeout and failure return no score',async()=>{
 let aborted=false;
 const provider=createPronunciationGateway({region:'eastus',key:'fixture-only',fetcher:async(_url,init)=>new Promise(()=>init.signal.addEventListener('abort',()=>{aborted=true}))});
 assert.deepEqual(await assessWithFallback(provider,{taskId:'shadowing',bytes:wav()},10),{status:'unavailable',result:null});assert.equal(aborted,true);
 assert.deepEqual(await assessWithFallback(async()=>{throw Error('offline')},{}),{status:'unavailable',result:null});
});
