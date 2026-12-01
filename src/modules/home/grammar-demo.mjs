// Newly authored illustrative grammar questions. No legacy bank, assessment or AI calls.
export const grammarDemo = Object.freeze([
  Object.freeze({id:'present-simple',level:'A1',sentence:'She _____ English every day.',choices:Object.freeze(['study','studies','studying']),answer:1,explanation:'Với chủ ngữ “She”, động từ study đổi thành studies trong thì hiện tại đơn.'}),
  Object.freeze({id:'past-simple',level:'A1',sentence:'We _____ to the library yesterday.',choices:Object.freeze(['go','went','going']),answer:1,explanation:'Yesterday chỉ thời điểm đã qua. Dạng quá khứ của go là went.'}),
  Object.freeze({id:'modal-can',level:'A1',sentence:'My brother can _____ very well.',choices:Object.freeze(['swims','swimming','swim']),answer:2,explanation:'Sau động từ khuyết thiếu can, dùng động từ nguyên mẫu không có to: can swim.'}),
]);
export function evaluateDemoAnswer(id,index){
  const question=grammarDemo.find(item=>item.id===id);
  if(!question||!Number.isInteger(index)||index<0||index>=question.choices.length) throw new RangeError('Invalid demo answer');
  return {correct:index===question.answer,answer:question.answer,explanation:question.explanation};
}
