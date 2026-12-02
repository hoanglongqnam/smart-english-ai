// Original guided writing, not an AI or proficiency assessment.
import {scoreExercise} from '../exercises/scoring-core.mjs';
const tasks=[
 {id:'rewrite-sentence',title:'Viết lại câu',prompt:'My school has a library. → There ...',instruction:'Viết lại câu dùng There is, giữ nguyên nghĩa.',accepted:['There is a library in my school.','There is a library at my school.','There is a library in my school','There is a library at my school'],hint:'There is + danh từ số ít + cụm chỉ nơi chốn.',explanation:'Dùng There is vì a library là danh từ số ít. In hoặc at my school đều phù hợp.'},
 {id:'guided-sentence',title:'Viết câu theo gợi ý',prompt:'Lan / go / to school / by bus / every day.',instruction:'Viết một câu hoàn chỉnh ở thì hiện tại đơn.',accepted:['Lan goes to school by bus every day.','Lan goes to school by bus every day','Every day, Lan goes to school by bus.','Every day Lan goes to school by bus.','Every day Lan goes to school by bus'],hint:'Lan là ngôi thứ ba số ít. Hãy kiểm tra dạng động từ go.',explanation:'Go đổi thành goes với chủ ngữ Lan; every day chỉ thói quen.'},
 {id:'short-paragraph',title:'Viết đoạn văn ngắn',prompt:'My school day',instruction:'Viết 30–50 từ về một ngày đi học tưởng tượng. Nêu giờ đến trường, môn học yêu thích và một hoạt động sau giờ học.',checklist:['Đã nêu đủ ba ý được yêu cầu chưa?','Đã dùng thì hiện tại đơn cho thói quen chưa?','Các câu có chủ ngữ, động từ và dấu câu phù hợp chưa?','Đã nối các ý bằng and, then hoặc after school khi phù hợp chưa?']}
];
export function writingTasks(){
 return tasks.map(({id,title,prompt,instruction})=>({id,title,prompt,instruction}));
}
export function reviewWriting(id,response){
 const task=tasks.find(t=>t.id===id);
 if(!task||typeof response!=='string'||!response.trim()||response.length>500)throw new TypeError('invalid writing response');
 const draft=response.trim();
 if(task.accepted){
  const exercise={id:task.id,version:1,type:'short-answer',prompt:task.prompt,options:[]};
  const result=scoreExercise(exercise,{exerciseId:task.id,version:1,type:'short-answer',acceptedAnswers:task.accepted},draft);
  return {kind:'sentence',matches:result.correct,feedback:result.correct?task.explanation:task.hint,example:task.accepted[0]};
 }
 const count=draft.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length??0;
 return {kind:'paragraph',wordCount:count,withinTarget:count>=30&&count<=50,checklist:[...task.checklist]};
}
