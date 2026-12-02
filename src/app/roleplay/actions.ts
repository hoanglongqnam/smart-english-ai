'use server';
import {roleplayActor} from '@/modules/companion/roleplay-access';
import {createLabQuota} from '@/modules/companion/guided.mjs';
import {createRoleplayGateway,roleplayTurn,type RoleplayReply} from '@/modules/companion/roleplay.mjs';
const take=createLabQuota({limit:12});
export async function nextRoleplay(sceneId:string,turn:number,utterance:string):Promise<{reply:RoleplayReply|null;error:string|null}>{
 const actor=await roleplayActor();
 if(!actor)return {reply:null,error:'Hội thoại chưa khả dụng.'};
 try{
  if(!take(actor.userId))return {reply:null,error:'Em đã hết lượt luyện trong phút này. Hãy thử lại sau.'};
  // Only synthetic transport. No network, no external model, no saved conversation.
  const provider=process.env.ROLEPLAY_GATEWAY_MODE==='fixture'?createRoleplayGateway({provider:'9router-local',model:'fixture/roleplay-selector',apiKey:'synthetic-only',fetcher:async()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:'1'}}]}),{headers:{'Content-Type':'application/json'}})}):undefined;
  return {reply:await roleplayTurn({sceneId,turn,utterance,provider}),error:null};
 }catch{return {reply:null,error:'Hãy nhập câu trả lời hợp lệ (tối đa 300 ký tự).'}}
}
