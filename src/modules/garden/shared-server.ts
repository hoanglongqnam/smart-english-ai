import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {learningDatabase} from '../missions/server';
import {sharedGardenLabLearner} from '../shared-learning/local-app-mode.mjs';
import {createGardenRecallAdapter} from '../shared-learning/garden-recall-adapter.mjs';
import {readGardenState,type GardenLevel,type GardenReply} from './contract';
// null means mode not selected for this request. Once selected, never fall back.
type Command={kind:'start';level:GardenLevel}|{kind:'answer';dayId:string;position:number;choice:number};
export async function sharedGardenCommand(command:Command):Promise<GardenReply|null>{
 const allowed=sharedGardenLabLearner(process.env);
 if(!allowed)return null;
 try{
  const a=await verifiedActor();
  if(a.userId.toLowerCase()!==allowed)return null;
  const sql=learningDatabase();
  let state:unknown;
  if(command.kind==='start'){
   const [{result}]=await sql<{result:unknown}[]>`select private.shared_garden_start(${a.userId}::uuid,${a.sessionId}::uuid,${command.level}::text) as result`;
   state=result;
  }else{
   const answer=createGardenRecallAdapter({
    transaction:fn=>sql.begin(async tx=>{
     await tx.unsafe("set local statement_timeout='10s'");
     await tx.unsafe("set local lock_timeout='10s'");
     return fn(tx);
    }),
    verifyActor:async()=>a,clock:()=>new Date().toISOString()
   });
   state=(await answer({dayId:command.dayId.toLowerCase(),position:command.position,choice:command.choice})).state;
  }
  const parsed=readGardenState(state);
  return parsed?{ok:true,state:parsed}:{ok:false,error:'Dữ liệu khu vườn chưa sẵn sàng.'};
 }catch(e){
  const code=typeof e==='object'&&e!==null&&'code' in e?String(e.code):'';
  return {ok:false,error:code==='55000'?'Lịch ôn tập hoặc phiên học đã thay đổi. Hãy kiểm tra lại khu vườn; nếu chưa thể tiếp tục, quay lại ngày mai.':'Chưa thể đồng bộ khu vườn. Hãy thử lại.'};
 }
}
