// OpenAI-compatible bounded selector. Only authored lesson data; no learner text or identity.
const endpoints=Object.freeze({openrouter:'https://openrouter.ai/api/v1/chat/completions','9router-cloud':'https://9router.com/v1/chat/completions','9router-local':'http://127.0.0.1:20128/v1/chat/completions'});
export const MAX_HINT_TOKENS=32;
const MAX_RESPONSE_BYTES=16384;
export function createHintGateway({provider,model,apiKey,fetcher=fetch}){
 if(!Object.hasOwn(endpoints,provider)||typeof model!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/.test(model)||typeof apiKey!=='string'||!apiKey.trim()||apiKey.length>512||/[\r\n]/.test(apiKey))throw new TypeError('invalid gateway configuration');
 return async (request,signal)=>{
  if(!request||Object.keys(request).length!==3||typeof request.lessonId!=='string'||!/^[a-z0-9-]{1,60}$/.test(request.lessonId)||![1,2].includes(request.stage)||!Array.isArray(request.hints)||request.hints.length!==2||request.hints.some(h=>typeof h!=='string'||!h.trim()||h.length>500))throw new TypeError('invalid hint request');
  if(signal?.aborted)throw new Error('gateway aborted');
  const response=await fetcher(endpoints[provider],{method:'POST',redirect:'error',cache:'no-store',signal,headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:'Choose the clearest next teaching hint for this fictional English exercise. Return only 0 or 1. Do not generate text.'},{role:'user',content:JSON.stringify({lessonId:request.lessonId,stage:request.stage,hints:request.hints})}],max_tokens:MAX_HINT_TOKENS,stream:false})});
  if(!response.ok||!response.body||!response.headers.get('content-type')?.includes('application/json'))throw new Error('gateway unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,raw='';
  try{
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_RESPONSE_BYTES)throw new Error('gateway response too large');raw+=decoder.decode(value,{stream:true});}
   raw+=decoder.decode();
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const data=JSON.parse(raw),choice=data?.choices?.[0],content=choice?.message?.content;
  if(choice?.finish_reason!=='stop'||typeof content!=='string'||!(/^[01]$/.test(content.trim())))throw new Error('invalid gateway reply');
  return Number(content.trim());
 };
}
