import ClozeChoiceResponse from '@/modules/exercises/cloze-choice-response';
import MultiBlankResponse from '@/modules/exercises/multi-blank-response';
import StructuredResponse from '@/modules/exercises/structured-response';
import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {notFound,redirect} from 'next/navigation';
import {learningError} from '@/modules/missions/server';
import {readingAssessmentEnabled,readingAssessmentKeys,loadReadingAssessment,type ReadingAssessmentView} from '@/modules/studios/reading-assessment-server';
import {startReadingAction,answerReadingAction} from './actions';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default async function ReadingAssessment({searchParams}:{searchParams:Promise<{status?:string;activity?:string}>}){
 if(!readingAssessmentEnabled())notFound();
 const params=await searchParams,key=params.activity??'literal';
 if(!readingAssessmentKeys().includes(key))notFound();
 let state:ReadingAssessmentView|null;
 try{state=await loadReadingAssessment(key)}catch(e){
  if(learningError(e)==='auth')redirect('/login');
  return <main className="learning"><h1>Bài đọc không khả dụng</h1><p role="alert">Nội dung hoặc quyền truy cập đã thay đổi.</p><Link href="/today">Về hành trình hôm nay</Link></main>;
 }
 if(!state)notFound();
 const {view,session}=state;
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · READING STUDIO · LAB</p>
 <h1>{view.title}</h1><p>Đọc hiểu · Lớp {view.grade} · Mục tiêu {view.cefr}</p>
 <nav aria-label="Dạng bài đọc">{readingAssessmentKeys().map(k=><p key={k}><Link aria-current={k===key?'page':undefined} href={k==='literal'?'/reading-assessment':'/reading-assessment?activity='+k}>{({literal:'Đọc hiểu',cloze:'Cloze Choice','open-cloze':'Open Cloze',gapped:'Gapped Text',context:'Từ vựng theo ngữ cảnh'} as Record<string,string>)[k]}</Link></p>)}</nav>
 {params.status&&<p role="alert" className="notice">Chưa ghi nhận yêu cầu mới. Tiến độ hiện tại đã được tải lại.</p>}
 {session?.completed?<section className="tile"><h2>Hoàn thành bài đọc!</h2><p role="status">{session.lastCorrect?'Câu trả lời chính xác.':'Câu trả lời chưa chính xác. Cần luyện tập thêm.'}</p><p>Đã ghi nhận bằng chứng học tập và điểm hoàn thành nhiệm vụ. Không xác định trình độ CEFR từ một bài đọc.</p></section>:
 <><section className="tile"><h2>Đọc đoạn văn</h2><p lang="en" className="studio-passage">{view.passage}</p></section>
 {!session?<form action={startReadingAction.bind(null,key)}><button>Bắt đầu bài đọc</button></form>:
 <section className="tile"><h2 lang="en">{view.exercise.prompt}</h2>
 <form action={answerReadingAction.bind(null,key)}>
 <input type="hidden" name="sessionId" value={session.id}/><input type="hidden" name="expectedRevision" value={session.revision}/><input type="hidden" name="idempotencyKey" value={randomUUID()}/>
 {view.exercise.type==='cloze-choice'?<ClozeChoiceResponse key={view.exercise.id+':'+session.revision} exercise={view.exercise}/>:view.exercise.type==='multi-blank'?<MultiBlankResponse key={view.exercise.id+':'+session.revision} exercise={view.exercise}/>:view.exercise.type==='gapped-text'?<StructuredResponse key={view.exercise.id+':'+session.revision} exercise={view.exercise}/>:<><fieldset><legend>Chọn một đáp án</legend>{view.exercise.options.map(o=><label key={o.id} className="choice"><input type="radio" name="response" value={o.id} required/><span lang="en">{o.label}</span></label>)}</fieldset>
 <button>Gửi câu trả lời</button></>}</form></section>}</>}
 <Link href="/today">Về hành trình hôm nay</Link></main>;
}
