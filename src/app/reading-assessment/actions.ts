'use server';
import {redirect} from 'next/navigation';
import {learningError} from '@/modules/missions/server';
import {readingAssessmentEnabled,readingAssessmentKeys,startReadingAssessment,submitReadingAssessment} from '@/modules/studios/reading-assessment-server';
function strict(form:FormData,keys:string[]){
 for(const k of form.keys())if(!k.startsWith('$ACTION_')&&!keys.includes(k))throw new TypeError('invalid field');
 const out:Record<string,string>={};
 for(const k of keys){const v=form.getAll(k);if(v.length!==1||typeof v[0]!=='string')throw new TypeError('invalid field');out[k]=v[0]}
 return out;
}
function route(key:string){return key==='literal'?'/reading-assessment':'/reading-assessment?activity='+encodeURIComponent(key)}
function statusPath(path:string,status:string){return status==='auth'?'/login':path+(path.includes('?')?'&':'?')+'status='+status}
export async function startReadingAction(key:string,form:FormData){
 if(!readingAssessmentEnabled())redirect('/today');
 if(!readingAssessmentKeys().includes(key))redirect('/reading-assessment');
 let path=route(key);
 try{strict(form,[]);await startReadingAssessment(key)}catch(e){const status=learningError(e);path=statusPath(path,status)}
 redirect(path);
}
export async function answerReadingAction(key:string,form:FormData){
 if(!readingAssessmentEnabled())redirect('/today');
 if(!readingAssessmentKeys().includes(key))redirect('/reading-assessment');
 let path=route(key);
 try{
  const v=strict(form,['sessionId','expectedRevision','idempotencyKey','response']);
  if(!/^\d+$/.test(v.expectedRevision))throw new TypeError('invalid revision');
  await submitReadingAssessment(key,{...v,expectedRevision:Number(v.expectedRevision)});
 }catch(e){const status=learningError(e);path=statusPath(path,status)}
 redirect(path);
}
