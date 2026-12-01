'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import type {PlacementQuestion,PlacementResult} from '@/modules/placement/preview.mjs';
import {submitPlacement} from './actions';

export default function PlacementQuiz({questions}:{questions:PlacementQuestion[]}){
 const [answers,setAnswers]=useState<(number|null)[]>(()=>questions.map(()=>null));
 const [position,setPosition]=useState(0);
 const [started,setStarted]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [result,setResult]=useState<PlacementResult|null>(null);
 const pending=useRef(false);
 const heading=useRef<HTMLHeadingElement>(null);
 const total=questions.length;
 const completed=answers.filter(a=>a!==null).length;
 const question=questions[position];
 function focusHeading(){requestAnimationFrame(()=>heading.current?.focus());}
 function restart(){setAnswers(questions.map(()=>null));setPosition(0);setStarted(false);setResult(null);setError('');focusHeading();}
 async function next(){
  if(pending.current||answers[position]===null)return;
  if(position+1<total){setPosition(p=>p+1);focusHeading();return;}
  if(completed!==total)return;
  pending.current=true;setBusy(true);setError('');
  try{setResult(await submitPlacement(answers));focusHeading();}
  catch{setError('Chưa thể chấm bài. Câu trả lời vẫn còn, hãy thử lại.');}
  finally{pending.current=false;setBusy(false);}
 }
 const panel={background:'#fff',border:'1px solid #d7e4dd',borderRadius:18,padding:'clamp(16px,4vw,32px)',maxWidth:760};
 if(!started)return <section style={panel}><h2 ref={heading} tabIndex={-1}>Sẵn sàng chưa?</h2><p>12 câu · khoảng 5–8 phút · chọn một đáp án mỗi câu. Bạn có thể quay lại để sửa trước khi nộp.</p><button onClick={()=>{setStarted(true);focusHeading();}}>Bắt đầu kiểm tra →</button></section>;
 if(result)return <section style={panel}><h2 ref={heading} tabIndex={-1}>Kết quả bài kiểm tra mẫu</h2><p style={{fontSize:32,fontWeight:800}}>{result.correct}/{result.total} câu đúng</p><p>Kết quả phản ánh lần làm bài này, không phải chứng nhận năng lực.</p><h3>Những chủ đề đã thực hành</h3>{result.breakdown.map(t=><div key={t.label} style={{marginBottom:16}}><strong>{t.label}: {t.correct}/{t.total}</strong><progress aria-label={t.label} value={t.correct} max={t.total} style={{width:'100%',display:'block'}}/><span>{t.correct===t.total?'Đã trả lời đúng các câu mẫu':'Gợi ý: ôn lại chủ đề này'}</span></div>)}{result.review.length>0&&<><h3>Hiểu những câu chưa đúng</h3>{result.review.map(r=><details key={r.id}><summary>{r.id}. {r.prompt}</summary><p>Bạn chọn: {r.selected}. Đáp án: {r.answer}. {r.explanation}</p></details>)}</>}<p><Link href="/#grammar-preview">Luyện tập ngữ pháp mẫu →</Link></p><button onClick={restart}>Làm lại bài mẫu</button></section>;
 return <section style={panel}><p aria-live="polite">Câu {position+1}/{total} · Đã chọn {completed}/{total}</p><progress aria-label="Tiến độ" value={completed} max={total} style={{width:'100%'}}/><p>{question.topic}</p><h2 ref={heading} tabIndex={-1}>{question.prompt}</h2><div role="group" aria-label="Chọn đáp án" style={{display:'grid',gap:10}}>{question.choices.map((choice,index)=><button key={choice} type="button" aria-pressed={answers[position]===index} disabled={busy} onClick={()=>setAnswers(previous=>previous.map((a,i)=>i===position?index:a))} style={{textAlign:'left',background:answers[position]===index?'#175d48':'#edf6ff',color:answers[position]===index?'white':'#18382e',border:'2px solid '+(answers[position]===index?'#175d48':'#b9d6ef')}}>{String.fromCharCode(65+index)}. {choice}{answers[position]===index?' ✓':''}</button>)}</div>{error&&<p role="alert">{error}</p>}<div style={{display:'flex',flexWrap:'wrap',gap:12,marginTop:24}}><button type="button" disabled={position===0||busy} onClick={()=>{setPosition(p=>p-1);focusHeading();}} style={{opacity:position===0 ? 0.45 : 1}}>← Câu trước</button><button type="button" disabled={answers[position]===null||busy} onClick={next} style={{opacity:(answers[position]===null||busy) ? 0.45 : 1}}>{busy?'Đang chấm…':position+1===total?'Nộp bài và xem kết quả':'Câu tiếp theo →'}</button></div></section>;
}
