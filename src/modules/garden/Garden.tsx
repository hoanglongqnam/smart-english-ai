'use client';
import {useEffect,useRef,useState} from 'react';
import {answerGarden,checkInGarden,loadGarden,startGarden} from './actions';
import {gardenLevels,type GardenLevel,type GardenReply,type GardenState} from './contract';
import styles from './garden.module.css';
import {dailyPromptKey} from '@/modules/home/account-display.mjs';
const stages=[{at:0,name:'Mầm non mới nhú',icon:'🌱'},{at:3,name:'Mầm xanh vươn mình',icon:'🌿'},{at:7,name:'Cây non khỏe mạnh',icon:'🪴'},{at:14,name:'Cây xanh tươi tốt',icon:'🌳'},{at:30,name:'Cây nở hoa',icon:'🌸'},{at:60,name:'Cây tri thức',icon:'🌳'}];
export default function Garden({initial,homeAccountId}:{initial:GardenReply;homeAccountId?:string}){
 const [state,setState]=useState<GardenState|null>(initial.ok?initial.state:null);
 const [level,setLevel]=useState<GardenLevel>('A1');
 const [error,setError]=useState(initial.ok?'':initial.error);
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState<GardenState['feedback']>();
 const dialog=useRef<HTMLDialogElement>(null);
 const opened=useRef(false),inFlight=useRef(false);
 useEffect(()=>{
  if(initial.ok&&initial.state.available&&!initial.state.session?.completed&&!opened.current){
   opened.current=true;
   const key=homeAccountId?dailyPromptKey(homeAccountId,initial.state.day):null;
   if(key){try{if(localStorage.getItem(key)==='1')return;}catch{/* storage can be unavailable */}}
   if(dialog.current&&!dialog.current.open){
    dialog.current.showModal();
    if(key){try{localStorage.setItem(key,'1');}catch{/* no persistence when storage is blocked */}}
   }
  }
 },[initial,homeAccountId]);
 const days=state?.wateredDays??0;
 const stage=stages.reduce((a,s)=>days>=s.at?s:a,stages[0]);
 const next=stages.find(s=>s.at>days);
 const progress=next?Math.round((days-stage.at)/(next.at-stage.at)*100):100;
 const session=state?.session;
 async function run(action:()=>Promise<GardenReply>,showFeedback=false){
  if(inFlight.current)return;
  inFlight.current=true;setBusy(true);setError('');
  try{
   const result=await action();
   if(!result.ok){setError(result.error);return;}
   setState(result.state);
   setFeedback(showFeedback?result.state.feedback:undefined);
   if(result.state.reason==='insufficient_due_or_reviewed_words')setError('Hôm nay chưa đủ 5 từ đến hạn hoặc từ mới đã duyệt ở mức này. Bạn có thể thử mức khác hoặc quay lại ngày mai.');
  }catch{setError('Mất kết nối. Bạn có thể thử lại mà không mất lượt.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 function open(){setFeedback(undefined);setError('');dialog.current?.showModal();}
 function close(){dialog.current?.close();}
 const body=<>
  <div className={styles.heading}><div><span className={styles.eyebrow}>VƯỜN TỪ VỰNG</span><h2 id="garden-title">Cây tri thức của bạn</h2></div><span className={styles.dew}>💧 {state?.dew??0} giọt sương</span></div>
  <div className={styles.plant}>
   <div className={styles.track}><span>{stage.icon}<small>{stage.name}</small></span><div><div className={styles.bar}><i style={{width:progress+'%'}}/></div><small>{next?'Còn '+(next.at-days)+' ngày':'Đã trưởng thành'}</small></div><span>{next?.icon??'🏆'}<small>{next?.name??'Hoàn thành'}</small></span></div>
   <div className={styles.plantIcon} aria-hidden="true">{stage.icon}</div>
   <h3>Cây {days} ngày</h3><small>{stage.name}</small>
   <p className={styles.quote}>“Thêm một từ, thêm một sắc màu trong bức tranh ngôn ngữ của bạn.”</p>
  </div>
  {state?<><div className={styles.checkin}><h3>ĐIỂM DANH NHẬN GIỌT SƯƠNG</h3><div className={styles.week}>
    {Array.from({length:7},(_,i)=><div key={i} data-done={i<(state.checkedIn?state.streak:state.streak===7?0:state.streak)}><b>+{i===6?200:20}</b><span>💧</span><small>{i+1}</small></div>)}
   </div><button type="button" disabled={busy||state.checkedIn} onClick={()=>void run(checkInGarden)}>{state.checkedIn?'Đã điểm danh hôm nay':state.streak===6?'Nhận ngay +200':'Nhận ngay +20'}</button></div>
   <div className={styles.missions}><h3>NHIỆM VỤ HẰNG NGÀY</h3><div className={styles.mission}><span>🌱 Tưới cây bằng từ vựng</span><b>{session?.answered??0}/5</b></div><div className={styles.bar}><i style={{width:((session?.answered??0)*20)+'%'}}/></div>
    <div className={styles.mission}><span>📖 Từ mới đã học</span><b>{session?.newCount??0}</b></div><div className={styles.mission}><span>🔁 Từ đã ôn</span><b>{session?.reviewCount??0}</b></div>
    <button type="button" disabled={busy||!state.available||session?.completed} onClick={open}>{session?.completed?'🌟 Đã tưới cây hôm nay':session?'Tiếp tục tưới cây':'Tưới cây ngay 💧'}</button>
    {!state.available&&<p className={styles.muted}>Ngân hàng từ vựng đang chờ kiểm duyệt trước khi mở luyện tập.</p>}
   </div></>:<div><p>Chưa tải được khu vườn.</p><button type="button" disabled={busy} onClick={()=>void run(loadGarden)}>Thử lại</button></div>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
 </>;
 return <section className={homeAccountId?styles.homeGarden:styles.garden} aria-label="Vườn từ vựng">
  {homeAccountId?<details className={styles.homeDetails}><summary><span className={styles.summaryIcon} aria-hidden="true">{stage.icon}</span><span className={styles.summaryText}><strong>Vườn từ vựng</strong><small>{state?('Cây '+days+' ngày · '+(session?.answered??0)+'/5 từ hôm nay'):'Chưa tải được khu vườn'}</small></span><span className={styles.summaryDew}>{state?'💧 '+state.dew+' giọt sương':''}</span><span className={styles.chevron} aria-hidden="true">⌄</span></summary><div className={styles.garden}>{body}</div></details>:body}
  <dialog ref={dialog} className={styles.modal} aria-label="Học 5 từ vựng mỗi ngày" onCancel={e=>{if(busy)e.preventDefault();}}>
   <button type="button" className={styles.close} aria-label="Đóng, học sau" disabled={busy} onClick={close}>×</button>
   {feedback?<div className={styles.center}><div className={styles.round}>{feedback.correct?'🎉':'💡'}</div><h2>{feedback.correct?'Chính xác!':'Không sao, học thêm nhé!'}</h2><p>Nghĩa đúng: <strong>{feedback.meaning}</strong></p><p lang="en">{feedback.example}</p><button type="button" onClick={()=>setFeedback(undefined)}>{session?.completed?'Xem kết quả':'Câu tiếp theo'}</button></div>
   :session?.completed?<div className={styles.center}><div className={styles.round}>{session.correct>=4?'🌟':'👍'}</div><h2>{session.correct}/5 đúng!</h2><p>Hoàn thành nhiệm vụ, cây của bạn lớn thêm 1 ngày. Những từ chưa nhớ sẽ được ôn lại.</p><button type="button" onClick={close}>Tiếp tục học nhé!</button></div>
   :session?.question?<div className={styles.quiz}><div className={styles.quizTop}><div className={styles.segments}>{Array.from({length:5},(_,i)=><i key={i} data-done={i<session.answered} data-current={i===session.answered}/>)}</div><small>{session.answered+1}/5</small></div><p className={styles.quizLabel}>CHỌN Ý NGHĨA ĐÚNG</p><h2 lang="en">{session.question.word}</h2><div className={styles.options}>{session.question.choices.map((choice,i)=><button type="button" key={choice} disabled={busy} onClick={()=>void run(()=>answerGarden(session.id,session.question?.position,i+1),true)}>{choice}</button>)}</div></div>
   :<div className={styles.center}><div className={styles.round}>🌿</div><h2>{homeAccountId?'Học 5 từ vựng hôm nay':'Cây đang vươn vai!'}</h2><p>Tưới cây bằng 5 câu hỏi từ vựng nhanh nhẹ nhàng nhé!</p><label className={styles.level}>Mức từ mới<select value={level} onChange={e=>setLevel(e.target.value as GardenLevel)} disabled={busy}>{gardenLevels.map(l=><option key={l}>{l}</option>)}</select></label><small>Gợi ý: Pre-A1 – A2 cho THCS; B1 – C1 là mở rộng.</small><button type="button" disabled={busy||!state?.available} onClick={()=>void run(()=>startGarden(level))}>{busy?'Đang tải…':'Tưới cây ngay 💧'}</button></div>}
   {busy&&<p role="status" className={styles.muted}>Đang đồng bộ…</p>}{error&&<p role="alert" className={styles.error}>{error}</p>}
  </dialog>
 </section>;
}
