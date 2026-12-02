'use server';
import {redirect} from 'next/navigation';
import {learningEnabled,startMission,submitAttempt,validId,learningError} from '@/modules/missions/server';
function strictForm(form:FormData,keys:string[]){
 for(const k of form.keys())if(!k.startsWith('$ACTION_')&&!keys.includes(k))throw new TypeError('invalid field');
 const out:Record<string,string>={};
 for(const k of keys){const v=form.getAll(k);if(v.length!==1||typeof v[0]!=='string')throw new TypeError('invalid field');out[k]=v[0]}
 return out;
}
export async function startAction(form:FormData){
 if(!learningEnabled())redirect('/today');
 let path='/learn';
 try{const v=strictForm(form,['missionId']);path='/learn/'+await startMission(v.missionId)}
 catch(e){const status=learningError(e);path=status==='auth'?'/login':'/learn?status='+status}
 redirect(path);
}
export async function answerAction(form:FormData){
 if(!learningEnabled())redirect('/today');
 let path='/learn';
 try{
  const v=strictForm(form,['sessionId','expectedRevision','idempotencyKey','response']);
  if(!validId(v.sessionId)||!/^\d+$/.test(v.expectedRevision))throw new TypeError('invalid input');
  path='/learn/'+v.sessionId;
  await submitAttempt({...v,expectedRevision:Number(v.expectedRevision)});
 }catch(e){const status=learningError(e);path=status==='auth'?'/login':path+'?status='+status}
 redirect(path);
}
