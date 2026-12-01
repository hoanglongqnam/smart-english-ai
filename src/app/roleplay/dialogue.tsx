'use client';
import {useRef,useState} from 'react';
import type {RoleplayScene} from '@/modules/companion/roleplay.mjs';
import {nextRoleplay} from './actions';
type Entry={learner:string;reply:string;source:string};
export default function Dialogue({scene}:{scene:RoleplayScene}){
 const [history,setHistory]=useState<Entry[]>([]);
 const [draft,setDraft]=useState('');
 const [hint,setHint]=useState(false);
 const [pending,setPending]=useState(false);
 const [error,setError]=useState('');
 const busy=useRef(false);
 const turn=history.length,done=turn===scene.hints.length;
 async function send(){
  if(busy.current||done||!draft.trim())return;
  busy.current=true;setPending(true);setError('');
  try{
   const value=draft;
   const result=await nextRoleplay(scene.id,turn,value);
   if(!result.reply||result.reply.turn!==turn){setError(result.error??'Chưa nhận được phản hồi.');return}
   const reply=result.reply;
   setHistory(previous=>[...previous,{learner:value,reply:reply.reply,source:reply.source}]);
   setDraft('');setHint(false);
  }catch{setError('Mất kết nối. Em có thể thử lại.')}
  finally{busy.current=false;setPending(false)}
 }
 function reset(){if(busy.current)return;setHistory([]);setDraft('');setHint(false);setError('')}
 return <section className="tile" aria-labelledby={'scene-'+scene.id}>
 <h2 id={'scene-'+scene.id}>{scene.title}</h2><p>{scene.level} · {scene.goal}</p>
 <p><strong>{scene.role}:</strong> <span lang="en">{scene.opening}</span></p>
 <div aria-live="polite">{history.map((entry,i)=><div key={i}><p><strong>Em:</strong> <span lang="en">{entry.learner}</span></p><p><strong>{scene.role}:</strong> <span lang="en">{entry.reply}</span></p>{entry.source==='fallback'&&<small>Đang dùng câu hội thoại dự phòng.</small>}</div>)}</div>
 <p>{turn}/{scene.hints.length} lượt luyện tập</p>
 {done?<><h3>Hoàn thành lượt hội thoại!</h3><p>Tự đối chiếu với mục tiêu của tình huống. Số lượt không phải điểm năng lực hay đánh giá ngữ pháp.</p></>:<>
 <label>Câu trả lời của em<textarea lang="en" rows={3} maxLength={300} value={draft} disabled={pending} onChange={e=>setDraft(e.target.value)}/></label>
 <button type="button" disabled={pending||!draft.trim()} onClick={()=>void send()}>{pending?'Đang phản hồi…':'Gửi câu trả lời'}</button>
 <button type="button" disabled={pending} onClick={()=>setHint(v=>!v)}>{hint?'Ẩn gợi ý':'Gợi ý tiếng Việt'}</button>
 {hint&&<p role="status">{scene.hints[turn]}</p>}</>}
 {error&&<p role="alert">{error}</p>}
 <button type="button" disabled={pending} onClick={reset}>Luyện lại từ đầu</button>
 </section>
}
