'use client';
import {useActionState,useState} from 'react';
import type {WritingTask} from '@/modules/studios/writing-practice.mjs';
import {submitWriting} from './actions';
export default function WritingPractice({task}:{task:WritingTask}){
 const [draft,setDraft]=useState('');
 const [state,action,pending]=useActionState(submitWriting.bind(null,task.id),{review:null,error:null,submitted:null});
 const review=state.submitted===draft?state.review:null;
 return <section className="tile" aria-labelledby={task.id}>
 <h2 id={task.id}>{task.title}</h2><p lang="en" className="studio-passage">{task.prompt}</p><p>{task.instruction}</p>
 <form action={action}><label>Bài viết — {task.title}<textarea lang="en" name="response" value={draft} onChange={e=>setDraft(e.target.value)} required maxLength={500} rows={task.id==='short-paragraph'?6:3}/></label>
 <p>{draft.length}/500 ký tự</p><button disabled={pending||!draft.trim()}>{pending?'Đang kiểm tra…':'Xem phản hồi'}</button></form>
 {state.error&&<p role="alert">{state.error}</p>}
 {review&&<div aria-live="polite">
 {review.kind==='sentence'?<><h3>{review.matches?'Khớp đáp án mẫu!':'Thử chỉnh lại câu'}</h3><p>{review.feedback}</p>{!review.matches&&<p>Câu khác có thể vẫn đúng; hệ thống chỉ đối chiếu các mẫu đã duyệt.</p>}<details><summary>Xem câu mẫu</summary><p lang="en">{review.example}</p></details></>:<><h3>Tự kiểm tra đoạn văn</h3><p>{review.wordCount} từ — {review.withinTarget?'đạt độ dài gợi ý':'chưa nằm trong khoảng 30–50 từ'}.</p><ul>{review.checklist.map(item=><li key={item}><label><input type="checkbox"/>{item}</label></li>)}</ul><p>Chưa đánh giá ngữ pháp, nội dung hoặc trình độ bằng AI thật.</p>{state.feedback?.source==='fixture'&&<div><h4>Gợi ý theo rubric (Lab mô phỏng)</h4>{state.feedback.note?<><p>Đoạn cần tự kiểm tra: <q lang="en">{state.feedback.note.quote}</q></p><p>{state.feedback.note.hint}</p></>:<p>Chưa có gợi ý cụ thể từ bộ mô phỏng; hãy dùng danh sách tự kiểm tra. Điều này không có nghĩa bài viết không có lỗi.</p>}</div>}{state.feedback?.source==='fallback'&&<p>Chưa nhận được phản hồi rubric; hãy dùng danh sách tự kiểm tra.</p>}</>}
 <p>Sửa bài ở ô phía trên và kiểm tra lại.</p></div>}
 </section>;
}
