'use server';
import {configured,userClient} from '@/infrastructure/supabase/server';
import {sharedGardenCommand} from './shared-server';
import {isGardenLevel,readGardenState,type GardenReply} from './contract';
async function callGarden(name:string,args?:Record<string,unknown>):Promise<GardenReply>{
 try{
  if(!configured())return {ok:false,error:'Tính năng chưa được cấu hình.'};
  const client=await userClient();
  const {data:{user},error:authError}=await client.auth.getUser();
  if(authError||!user)return {ok:false,error:'Vui lòng đăng nhập lại.'};
  const {data,error}=await client.rpc(name,args??{});
  if(error)return {ok:false,error:'Chưa thể đồng bộ khu vườn. Hãy thử lại.'};
  const state=readGardenState(data);
  return state?{ok:true,state}:{ok:false,error:'Dữ liệu khu vườn chưa sẵn sàng.'};
 }catch{return {ok:false,error:'Chưa thể kết nối khu vườn.'};}
}
export async function loadGarden(){return callGarden('garden_status');}
export async function startGarden(level:unknown):Promise<GardenReply>{
 if(!isGardenLevel(level))return {ok:false,error:'Mức từ vựng không hợp lệ.'};
 const shared=await sharedGardenCommand({kind:'start',level});
 return shared??callGarden('garden_start',{p_level:level});
}
export async function answerGarden(dayId:unknown,position:unknown,choice:unknown):Promise<GardenReply>{
 if(typeof dayId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dayId)||typeof position!=='number'||!Number.isInteger(position)||position<1||position>5||typeof choice!=='number'||!Number.isInteger(choice)||choice<1||choice>4)return {ok:false,error:'Câu trả lời không hợp lệ.'};
 const shared=await sharedGardenCommand({kind:'answer',dayId,position,choice});
 return shared??callGarden('garden_answer',{p_day_id:dayId,p_position:position,p_choice:choice});
}
export async function checkInGarden(){return callGarden('garden_checkin');}
