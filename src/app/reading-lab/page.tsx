import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {learningError} from '@/modules/missions/server';
import {readingStudioEnabled,loadReadingPreview} from '@/modules/studios/reading-server';
import type {ReadingLearnerView} from '@/modules/studios/reading-catalog.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default async function ReadingLab(){
 if(!readingStudioEnabled())notFound();
 let view:ReadingLearnerView|null;
 try{view=await loadReadingPreview()}catch(error){
  if(learningError(error)==='auth')redirect('/login');
  return <main className="learning"><h1>Bài đọc không khả dụng</h1><p role="alert">Nội dung chưa sẵn sàng hoặc quyền truy cập đã thay đổi.</p><Link href="/today">Về hành trình hôm nay</Link></main>;
 }
 if(!view)notFound();
 const e=view.exercise;
 return <main className="learning">
  <p className="eyebrow">ENGLISH QUEST · READING STUDIO · LAB</p>
  <h1>{view.title}</h1>
  <p>Đọc hiểu · Lớp {view.grade} · Mục tiêu {view.cefr}</p>
  <p className="notice">Xem trước bài đọc đã duyệt. Chưa nộp bài, chấm điểm hoặc ghi lịch ôn tập trong chế độ này.</p>
  <section className="tile" aria-labelledby="reading-passage-title">
   <h2 id="reading-passage-title">Đọc đoạn văn</h2>
   <p className="studio-passage" lang="en">{view.passage}</p>
  </section>
  <section className="tile" aria-labelledby="reading-question-title">
   <h2 id="reading-question-title">Câu hỏi luyện tập</h2>
   <p className="studio-passage" lang="en">{e.prompt}</p>
   {e.options.length>0&&<ul lang="en">{e.options.map(o=><li key={o.id}>{o.label}</li>)}</ul>}
   {e.slots?.map((slot,i)=><div key={i}><h3>Chỗ trống {i+1}</h3><ul lang="en">{slot.map(o=><li key={o.id}>{o.label}</li>)}</ul></div>)}
   <p>Đây là nội dung xem trước, không phải kết quả đánh giá trình độ.</p>
  </section>
  <Link href="/today">Về hành trình hôm nay</Link>
 </main>;
}
