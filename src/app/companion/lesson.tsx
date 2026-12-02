'use client';
import {useActionState,useState} from 'react';
import type {CompanionLesson} from '@/modules/companion/guided.mjs';
import {askCompanion} from './actions';
export default function Lesson({lesson}:{lesson:CompanionLesson}){
 const [draft,setDraft]=useState('');
 const [state,action,pending]=useActionState(askCompanion.bind(null,lesson.id),{reply:null,error:null});
 const stage=state.reply?.stage??0;
 return <section className="tile" aria-labelledby={lesson.id}>
 <h2 id={lesson.id}>{lesson.title}</h2><p lang="en" className="studio-passage">{lesson.prompt}</p><p>{lesson.goal}</p>
 <label>Thử viết câu của em<textarea lang="en" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={500} rows={3}/></label>
 <p>Ô nháp chỉ ở trình duyệt, không gửi cho trợ giảng. Em có thể tự sửa sau mỗi gợi ý.</p>
 {state.reply&&<div aria-live="polite"><h3>{state.reply.kind==='example'?'Câu mẫu và giải thích':'Gợi ý '+stage}</h3><p>{state.reply.text}</p>{state.reply.source==='selected'&&<small>Gợi ý được chọn bởi bộ kiểm thử Gateway (không gọi AI thật).</small>}{state.reply.source==='fallback'&&<small>Đang dùng gợi ý dự phòng.</small>}{state.reply.explanation&&<p>{state.reply.explanation}</p>}</div>}
 {state.error&&<p role="alert">{state.error}</p>}
 {stage<3&&<form action={action}><input type="hidden" name="stage" value={stage+1}/><button disabled={pending}>{pending?'Đang mở gợi ý…':stage===0?'Cho em gợi ý':stage===1?'Gợi ý thêm':'Xem câu mẫu'}</button></form>}
 {stage===3&&<p>So sánh câu của em với mẫu. Có thể có nhiều cách viết đúng.</p>}
 </section>;
}
