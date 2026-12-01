'use client';
import {useActionState,useState} from 'react';
import type {Exercise} from '@/modules/exercises/renderer-contract.mjs';
import {submitListeningPractice} from './actions';
export default function Practice({questions}:{questions:Exercise[]}){
 const [state,action,pending]=useActionState(submitListeningPractice,{result:null,error:null});
 const [audioError,setAudioError]=useState(false);
 return <>
 <section className="tile"><h2>🎧 1. Nghe đoạn hội thoại</h2><p>Nghe lại nếu cần, chú ý địa điểm, thời gian và đồ vật.</p>
 <audio controls preload="metadata" aria-label="Đoạn nghe tiếng Anh" onError={()=>setAudioError(true)} style={{width:'100%'}}><source src="/listening-lab/meeting.ogg" type="audio/ogg"/></audio>
 {audioError&&<p role="alert">Không phát được audio. Hãy thử trình duyệt khác hoặc tải lại trang.</p>}
 </section>
 <section className="tile"><h2>2. Trả lời câu hỏi</h2>
 <form action={action}>{questions.map((q,i)=><fieldset key={q.id}><legend lang="en">{i+1}. {q.prompt}</legend>{q.options.map(o=><label className="choice" key={o.id}><input type="radio" name={q.id} value={o.id} required/><span lang="en">{o.label}</span></label>)}</fieldset>)}
 <button disabled={pending}>{pending?'Đang kiểm tra…':'Kiểm tra đáp án'}</button></form>
 {state.error&&<p role="alert">{state.error}</p>}</section>
 {state.result&&<section className="tile" aria-live="polite"><h2>3. Kết quả: {state.result.score}/{state.result.total}</h2>
 {state.result.results.map((r,i)=><div key={i}><h3>Câu {i+1}: {r.correct?'Chính xác!':'Cần luyện thêm'}</h3><p>Đáp án: <span lang="en">{r.answer}</span></p><p>{r.explanation}</p></div>)}
 <details><summary>Xem lời thoại</summary><p lang="en">{state.result.transcript}</p></details>
 <p>Đây là bài luyện mẫu. Kết quả không được ghi vào hồ sơ trình độ hoặc lịch ôn tập.</p><a href="/listening-studio">Luyện lại</a></section>}
 </>;
}
