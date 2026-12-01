'use server';
import {writingStudioAllowed} from '@/modules/studios/writing-access';
import {paragraphFeedback} from '@/modules/studios/writing-feedback-lab';
import type {WritingFeedback} from '@/modules/studios/writing-feedback.mjs';
import {reviewWriting,type WritingReview} from '@/modules/studios/writing-practice.mjs';
export type WritingState={review:WritingReview|null;error:string|null;submitted:string|null;feedback?:WritingFeedback};
export async function submitWriting(id:string,_previous:WritingState,form:FormData):Promise<WritingState>{
 if(!await writingStudioAllowed())return {review:null,error:'Bài luyện chưa khả dụng.',submitted:null};
 try{
  const values=form.getAll('response');
  if(values.length!==1||typeof values[0]!=='string')throw new TypeError('invalid response');
  for(const key of form.keys())if(key!=='response'&&!key.startsWith('$ACTION_'))throw new TypeError('invalid field');
  const review=reviewWriting(id,values[0]);
  const feedback=review.kind==='paragraph'?await paragraphFeedback(values[0]):undefined;
  return {review,error:null,submitted:values[0],feedback};
 }catch{return {review:null,error:'Hãy nhập bài viết hợp lệ (tối đa 500 ký tự).',submitted:null}}
}
