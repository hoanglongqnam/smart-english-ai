import {parsePronunciation,validatePcmWave} from './pronunciation.mjs';
import {speakingTasks} from './speaking-practice.mjs';
// Not exposed by a route or action. A real paid call requires separate consent and durable quota.
export function createPronunciationGateway({region,key,fetcher=fetch}){
 if(typeof region!=='string'||!/^[a-z0-9]{3,40}$/.test(region)||typeof key!=='string'||!key.trim()||key.length>512||/[\r\n]/.test(key))throw new TypeError('invalid speech configuration');
 return async ({taskId,bytes},signal)=>{
  const task=speakingTasks.find(t=>t.id===taskId&&t.id==='shadowing');
  if(!task||!validatePcmWave(bytes)||signal?.aborted)throw new TypeError('invalid speech request');
  const params={ReferenceText:task.model,GradingSystem:'HundredMark',Granularity:'Phoneme',Dimension:'Comprehensive',EnableMiscue:true,EnableProsodyAssessment:true,PhonemeAlphabet:'IPA'};
  const response=await fetcher('https://'+region+'.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed',{method:'POST',redirect:'error',cache:'no-store',signal,headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000','Pronunciation-Assessment':Buffer.from(JSON.stringify(params)).toString('base64'),'Accept':'application/json'},body:bytes});
  if(!response.ok||!response.body||!response.headers.get('content-type')?.includes('application/json'))throw new Error('speech unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder();let raw='',size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>131072)throw new Error('speech response too large');raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  return parsePronunciation(JSON.parse(raw),task.model);
 };
}
export async function assessWithFallback(provider,request,timeoutMs=5000){
 const controller=new AbortController();let timer;
 try{return {status:'available',result:await Promise.race([Promise.resolve().then(()=>provider(request,controller.signal)),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('timeout'))},timeoutMs)})])}}catch{return {status:'unavailable',result:null}}finally{clearTimeout(timer)}
}
