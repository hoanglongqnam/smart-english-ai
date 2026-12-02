'use client';
import {useRef,useState} from 'react';
import type {PracticeSet,PracticeFeedback} from '@/modules/engagement/practice.mjs';
import {checkPractice} from './actions';
export default function Game({set}:{set:PracticeSet}){
 const [index,setIndex]=useState(0),[choice,setChoice]=useState(''),[result,setResult]=useState<PracticeFeedback|null>(null),[correct,setCorrect]=useState(0),[pending,setPending]=useState(false),[error,setError]=useState('');
 const busy=useRef(false),done=index>=set.items.length,item=set.items[index];
 async function submit(){
  if(busy.current||done||result||!choice)return;
  busy.current=true;setPending(true);setError('');
  try{const reply=await checkPractice(set.id,item.id,choice);
   if(!reply.feedback||reply.feedback.itemId!==item.id){setError(reply.error??'Chưa có phản hồi.');return}
   setResult(reply.feedback);if(reply.feedback.correct)setCorrect(n=>n+1);
  }catch{setError('Chưa thể kiểm tra. Hãy thử lại.')}finally{busy.current=false;setPending(false)}
 }
 function next(){if(!result||busy.current)return;setIndex(n=>n+1);setChoice('');setResult(null);setError('')}
 function reset(){if(busy.current)return;setIndex(0);setChoice('');setResult(null);setCorrect(0);setError('')}
 return <section className="tile" aria-labelledby={'practice-'+set.id}>
 <h2 id={'practice-'+set.id}>{set.title}</h2><p>{set.description}</p>
 <progress aria-label="Tiến độ lượt chơi" value={index} max={set.items.length}/>
 {done?<><h3>Hoàn thành lượt chơi!</h3><p>{correct}/{set.items.length} câu khớp đáp án mẫu (lượt này).</p></>:<>
 <p>Câu {index+1}/{set.items.length}</p><p lang="en">{item.prompt}</p>
 <fieldset disabled={pending||!!result}><legend>Chọn câu trả lời</legend>{item.options.map(o=><label key={o.id} style={{display:'block'}}><input type="radio" name={set.id} value={o.id} checked={choice===o.id} onChange={()=>setChoice(o.id)}/><span lang="en">{o.label}</span></label>)}</fieldset>
 {!result?<button type="button" disabled={pending||!choice} onClick={()=>void submit()}>Kiểm tra</button>:<div aria-live="polite"><p>{result.correct?'Khớp đáp án mẫu!':'Chưa khớp đáp án mẫu.'}</p><p>{result.explanation}</p><button type="button" onClick={next}>Tiếp tục</button></div>}</>}
 {error&&<p role="alert">{error}</p>}
 <p>Điểm luyện tập không cấp thưởng, không tính vào năng lực hoặc bảng xếp hạng.</p>
 <button type="button" disabled={pending} onClick={reset}>Chơi lại</button>
 </section>
}
