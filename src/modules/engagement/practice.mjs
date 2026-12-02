import {scoreExercise} from '../exercises/scoring-core.mjs';
const sets=[
 {id:'arena',title:'Arena — Thử thách cá nhân',description:'Ba tình huống giao tiếp. Không giới hạn thời gian, không xếp hạng.',items:[
 ['arena-library','Choose the polite question.','Where are the English books, please?','Give me that book.','I books English.','Câu hỏi có please phù hợp khi hỏi vị trí sách.'],
 ['arena-direction','A friend asks how to get to the park. What can you say?','I am a park.','Go straight and turn left.','Yesterday is Monday.','Go straight và turn left diễn đạt hướng đi.'],
 ['arena-routine','Choose the sentence about a daily routine.','Mai walk to school yesterday.','Mai walking every day.','Mai walks to school every day.','Chủ ngữ Mai ở hiện tại đơn: walks.']]},
 {id:'mini-game',title:'Mini Game — Ghép nghĩa nhanh',description:'Chọn cụm từ phù hợp với tình huống.',items:[
 ['game-thanks','Someone helps you. What do you say?','Thank you!','Turn left.','Good night.','Thank you dùng để cảm ơn.'],
 ['game-time','Which phrase means “sau giờ học”?','Before breakfast','After school','At noon','After school nghĩa là sau giờ học.'],
 ['game-place','Which place is for borrowing books?','A bus stop','A swimming pool','A library','Library là thư viện.']]}
];
const correct=[0,1,2];
function exercise(row){return {id:row[0],version:1,type:'single-choice',prompt:row[1],options:row.slice(2,5).map((label,i)=>({id:'option-'+(i+1),label}))}}
export function practiceSets(){return sets.map(({id,title,description,items})=>({id,title,description,items:items.map(exercise)}))}
export function practiceFeedback(setId,itemId,choice){
 const set=sets.find(s=>s.id===setId);
 const index=set?.items.findIndex(r=>r[0]===itemId)??-1;
 if(!set||index<0)throw new TypeError('unknown practice item');
 const row=set.items[index],e=exercise(row);
 const answer='option-'+(correct[index]+1);
 const result=scoreExercise(e,{exerciseId:e.id,version:e.version,type:e.type,correctOptionId:answer},choice);
 return {itemId:e.id,correct:result.correct,explanation:row[5]};
}
