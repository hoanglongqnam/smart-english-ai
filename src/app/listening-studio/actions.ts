'use server';
import {listeningPracticeAllowed} from '@/modules/studios/listening-practice-access';
import {gradeListeningPractice} from '@/modules/studios/listening-practice.mjs';
import type {ListeningPracticeResult} from '@/modules/studios/listening-practice.mjs';
export type PracticeState={result:ListeningPracticeResult|null;error:string|null};
export async function submitListeningPractice(_previous:PracticeState,form:FormData):Promise<PracticeState>{
 if(!await listeningPracticeAllowed())return {result:null,error:'Bài luyện chưa khả dụng.'};
 try{
  const answers=['meeting-place','meeting-time','meeting-item'].map(key=>{
   const values=form.getAll(key);if(values.length!==1||typeof values[0]!=='string')throw new TypeError('invalid answer');
   return values[0];
  });
  return {result:gradeListeningPractice(answers),error:null};
 }catch{return {result:null,error:'Hãy chọn đủ ba câu trả lời hợp lệ.'}}
}
