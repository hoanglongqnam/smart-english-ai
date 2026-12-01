'use server';
import {labHintProvider} from '@/modules/companion/gateway-lab';
import {companionActor} from '@/modules/companion/access';
import {guide,createLabQuota,type GuideReply} from '@/modules/companion/guided.mjs';
const take=createLabQuota();
export type CompanionState={reply:GuideReply|null;error:string|null};
export async function askCompanion(lessonId:string,_previous:CompanionState,form:FormData):Promise<CompanionState>{
 const actor=await companionActor();
 if(!actor)return {reply:null,error:'Trợ giảng chưa khả dụng.'};
 try{
  for(const key of form.keys())if(key!=='stage'&&!key.startsWith('$ACTION_'))throw new TypeError('invalid field');
  const stages=form.getAll('stage');
  if(stages.length!==1||typeof stages[0]!=='string'||!['1','2','3'].includes(stages[0]))throw new TypeError('invalid stage');
  if(!take(actor.userId))return {reply:null,error:'Em đã dùng hết lượt gợi ý trong phút này. Hãy tự luyện thêm rồi thử lại.'};
  return {reply:await guide({lessonId,stage:Number(stages[0]),provider:labHintProvider()}),error:null};
 }catch{return {reply:null,error:'Chưa thể mở gợi ý. Hãy thử lại.'}}
}
