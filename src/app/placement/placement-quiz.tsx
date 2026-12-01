'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import type {PlacementAnswer,PlacementExam,PlacementResult,PlacementSubmission} from '@/modules/placement/preview.mjs';
import {beginPlacement,submitPlacement} from './actions';
import {readPlacementClock} from './placement-clock';

const emptyQuestions:PlacementExam['questions']=[];
const groups={foundation:'Lớp nền tảng',core:'Lớp củng cố',advanced:'Lớp nâng cao'};
const panel={background:'#fff',border:'1px solid #d7e4dd',borderRadius:18,padding:'clamp(16px,4vw,32px)',maxWidth:760};
const format=(ms:number)=>{const s=Math.ceil(ms/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};

export default function PlacementQuiz({version,duration}:{version:string;duration:number}){
 const [started,setStarted]=useState(false);
 const [exam,setExam]=useState<PlacementExam|null>(null);
 const questions=exam?.questions??emptyQuestions;
 const starting=useRef(false);
 const [position,setPosition]=useState(0);
 const [choice,setChoice]=useState<number|null>(null);
 const [remaining,setRemaining]=useState(duration);
 const [busy,setBusy]=useState(false);
 const [finished,setFinished]=useState(false);
 const [error,setError]=useState('');
 const [result,setResult]=useState<PlacementResult|null>(null);
 const answers=useRef<PlacementAnswer[]>([]);
 const index=useRef(0);
 const selected=useRef<number|null>(null);
 const deadline=useRef(0);
 const questionStart=useRef(0);
 const startTime=useRef(0);
 const pending=useRef(false);
 const sealed=useRef<PlacementSubmission|null>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 const total=questions.length;
 const question=questions[position];
 const focusHeading=useCallback(()=>requestAnimationFrame(()=>heading.current?.focus()),[]);
 const send=useCallback(async()=>{
  if(pending.current||!sealed.current)return;
  pending.current=true;setBusy(true);setError('');
  try{setResult(await submitPlacement(sealed.current));focusHeading();}
  catch{setError('Chưa thể chấm bài. Dữ liệu bài làm vẫn còn, hãy thử lại.');}
  finally{pending.current=false;setBusy(false);}
 },[focusHeading]);
 const record=useCallback((now:number,value:number|null)=>{
  const elapsedMs=Math.max(0,Math.floor(Math.min(now,deadline.current)-startTime.current)-Math.floor(questionStart.current-startTime.current));
  answers.current.push({id:questions[index.current].id,choice:value,elapsedMs});
  questionStart.current=Math.min(now,deadline.current);
  index.current+=1;
 },[questions]);
 const seal=useCallback(()=>{
  if(sealed.current||!exam)return;
  sealed.current={version,seed:exam.seed,answers:questions.map((q,i)=>answers.current[i]??{id:q.id,choice:null,elapsedMs:0})};
  setFinished(true);void send();
 },[exam,questions,send,version]);
 const expire=useCallback(()=>{
  if(sealed.current)return;
  if(index.current<total)record(deadline.current,selected.current);
  setRemaining(0);seal();
 },[record,seal,total]);
 useEffect(()=>{
  if(!started||finished)return;
  const tick=()=>{const left=Math.max(0,deadline.current-readPlacementClock());setRemaining(left);if(left===0)expire();};
  const timer=window.setInterval(tick,200);
  return ()=>window.clearInterval(timer);
 },[started,finished,expire]);
 async function start(){
  if(starting.current)return;
  starting.current=true;setBusy(true);setError('');
  try{const next=await beginPlacement();setExam(next);const now=readPlacementClock();startTime.current=now;questionStart.current=now;deadline.current=now+duration;setStarted(true);focusHeading();}
  catch{setError('Chưa thể tạo đề. Hãy thử lại.');}
  finally{starting.current=false;setBusy(false);}
 }
 function reset(){
  setExam(null);answers.current=[];index.current=0;selected.current=null;sealed.current=null;setPosition(0);setChoice(null);setRemaining(duration);setFinished(false);setStarted(false);setResult(null);setError('');focusHeading();
 }
 function choose(value:number){
  if(sealed.current||index.current!==position)return;
  if(readPlacementClock()>=deadline.current){expire();return;}
  selected.current=value;setChoice(value);
 }
 function advance(skip:boolean){
  if(sealed.current||index.current!==position)return;
  const now=readPlacementClock();
  if(now>=deadline.current){expire();return;}
  if(!skip&&selected.current===null)return;
  record(now,skip?null:selected.current);
  selected.current=null;setChoice(null);
  if(index.current===total){seal();return;}
  setPosition(index.current);focusHeading();
 }
 if(!started)return <section style={panel}><h2 ref={heading} tabIndex={-1}>Sẵn sàng chưa?</h2><p>30 câu · 20 phút · mỗi câu chọn một đáp án. Khi xác nhận hoặc bỏ qua, bạn sẽ chuyển sang câu tiếp theo và không quay lại. Hết giờ hệ thống tự nộp bài.</p><p>Trả lời đúng được điểm nền; xác nhận sớm được thưởng tối đa 20%. Câu sai hoặc bỏ qua không có điểm.</p>{error&&<p role="alert">{error}</p>}<button type="button" disabled={busy} onClick={start}>{busy?'Đang tạo đề…':'Bắt đầu kiểm tra →'}</button></section>;
 if(result)return <section style={panel}><h2 ref={heading} tabIndex={-1}>Kết quả kiểm tra mẫu</h2><p style={{fontSize:30,fontWeight:800,marginBottom:8}}>{result.points.toLocaleString('vi-VN')} / {result.max.toLocaleString('vi-VN')} điểm</p><p>{result.correct}/{result.total} câu đúng · {result.answered}/{result.total} câu đã trả lời · {result.percent}% điểm tối đa</p><h3>Gợi ý xếp lớp: {groups[result.group]}</h3><p>Đây là nhóm luyện tập thử nghiệm, không phải kết luận năng lực hoặc lớp học chính thức.</p><details><summary>Kiến thức cần củng cố</summary>{result.breakdown.map(t=><p key={t.label}>{t.label}: {t.correct}/{t.total} câu đúng</p>)}</details><details><summary>Điểm và thời gian từng câu</summary>{result.rows.map(r=><p key={r.id}>Câu {r.id} · {(r.elapsedMs/1000).toFixed(1)}s · {r.points}/{r.max} điểm</p>)}</details>{result.review.length>0&&<><h3>Hiểu những câu chưa đúng</h3>{result.review.map(r=><details key={r.id}><summary>{r.id}. {r.prompt}</summary><p>Bạn chọn: {r.selected??'Chưa trả lời'}. Đáp án: {r.answer}. {r.explanation}</p></details>)}</>}<p><Link href="/#grammar-preview">Luyện tập ngữ pháp mẫu →</Link></p><button type="button" onClick={reset}>Làm lại bài mẫu</button></section>;
 if(finished)return <section style={panel}><h2 ref={heading} tabIndex={-1}>Đã kết thúc bài làm</h2>{busy?<p role="status">Đang chấm bài…</p>:<><p role="alert">{error||'Chưa nhận được kết quả.'}</p><button type="button" onClick={send}>Thử chấm lại</button></>}</section>;
 return <section style={panel}><div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><p aria-live="polite">Câu {position+1}/{total}</p><strong role="timer" aria-label="Thời gian còn lại" style={{fontVariantNumeric:'tabular-nums',color:remaining<=60000?'#a52222':'#175d48',fontSize:24}}>{format(remaining)}</strong></div><progress aria-label="Tiến độ" value={position} max={total} style={{width:'100%'}}/><h2 ref={heading} tabIndex={-1}>{question.prompt}</h2><div role="group" aria-label="Chọn đáp án" style={{display:'grid',gap:10}}>{question.choices.map((option,i)=><button key={option} type="button" aria-pressed={choice===i} onClick={()=>choose(i)} style={{textAlign:'left',background:choice===i?'#175d48':'#edf6ff',color:choice===i?'white':'#18382e',border:'2px solid '+(choice===i?'#175d48':'#b9d6ef')}}>{String.fromCharCode(65+i)}. {option}{choice===i?' ✓':''}</button>)}</div><div style={{display:'flex',flexWrap:'wrap',gap:12,marginTop:24}}><button type="button" onClick={()=>advance(true)} style={{background:'#486357'}}>Bỏ qua</button><button type="button" disabled={choice===null} onClick={()=>advance(false)} style={{opacity:choice===null?0.45:1}}>{position+1===total?'Nộp bài':'Xác nhận và tiếp tục →'}</button></div></section>;
}
