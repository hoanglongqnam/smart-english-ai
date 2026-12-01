// Original synthetic practice only. Server callers keep keys and feedback private.
import {scoreExercise} from '../exercises/scoring-core.mjs';
export const transcript='Meet me at the library at nine. Bring your English book.';
const items=[
 ['meeting-place','Where will they meet?',['At the library','At the park','At the station'],0,'Library nghĩa là thư viện. Người nói dùng cụm “at the library”.'],
 ['meeting-time','What time will they meet?',['At eight','At nine','At ten'],1,'“At nine” nghĩa là lúc 9 giờ. Hãy chú ý từ chỉ thời gian.'],
 ['meeting-item','What should the listener bring?',['A phone','A notebook','An English book'],2,'“Bring your English book” nghĩa là mang theo sách tiếng Anh.']
].map(([id,prompt,labels,correct,explanation])=>({
 exercise:{id,version:1,type:'single-choice',prompt,options:labels.map((label,i)=>({id:'option-'+(i+1),label}))},
 correctOptionId:'option-'+(correct+1),explanation
}));
export function listeningPracticeQuestions(){
 return items.map(({exercise})=>({...exercise,options:exercise.options.map(o=>({...o}))}));
}
export function gradeListeningPractice(answers){
 if(!Array.isArray(answers)||answers.length!==items.length)throw new TypeError('invalid answers');
 const results=items.map(({exercise,correctOptionId,explanation},i)=>{
  const result=scoreExercise(exercise,{exerciseId:exercise.id,version:exercise.version,type:exercise.type,correctOptionId},answers[i]);
  return {correct:result.correct,answer:exercise.options.find(o=>o.id===correctOptionId).label,explanation};
 });
 return {score:results.filter(r=>r.correct).length,total:items.length,results,transcript};
}
