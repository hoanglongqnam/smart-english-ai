'use server';
import {engagementActor} from '@/modules/engagement/access';
import {practiceFeedback,type PracticeFeedback} from '@/modules/engagement/practice.mjs';
import {createLabQuota} from '@/modules/companion/guided.mjs';
const take=createLabQuota({limit:40});
export async function checkPractice(setId:string,itemId:string,choice:string):Promise<{feedback:PracticeFeedback|null;error:string|null}>{
 const actor=await engagementActor();
 if(!actor)return {feedback:null,error:'Bài luyện chưa khả dụng.'};
 try{
  if(!take(actor.userId))return {feedback:null,error:'Hãy nghỉ một chút trước khi luyện tiếp.'};
  return {feedback:practiceFeedback(setId,itemId,choice),error:null};
 }catch{return {feedback:null,error:'Câu trả lời không hợp lệ.'}}
}
