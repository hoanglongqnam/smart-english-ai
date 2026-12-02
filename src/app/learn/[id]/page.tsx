import ClozeChoiceResponse from '@/modules/exercises/cloze-choice-response';
import MultiBlankResponse from '@/modules/exercises/multi-blank-response';
import StructuredResponse from '@/modules/exercises/structured-response';
import {isStructured} from '@/modules/exercises/structured-contract.mjs';
import {TASK_KINDS} from '@/modules/exercises/task-kinds.mjs';
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {learningEnabled,missionState,learningError,validId,type MissionState} from '@/modules/missions/server';
import {answerAction} from '../actions';
import {missionTranscript} from '@/modules/studios/listening-mission-fixture.mjs';
import {writingMissionQuestions} from '@/modules/studios/writing-mission-fixture.mjs';
import WorldLab from '@/modules/world/world-lab';
import {missionWorldEnabled} from '@/modules/world/mission-world-policy.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default async function Mission({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{status?:string}>}){
 if(!learningEnabled())notFound();
 const {id}=await params;if(!validId(id))notFound();
 let state:MissionState;
 try{state=await missionState(id)}catch(e){if(learningError(e)==='auth')redirect('/login');return <main><h1>Nhiệm vụ không khả dụng</h1><p role="alert">Nội dung chưa sẵn sàng hoặc bạn không có quyền truy cập.</p><Link href="/learn">Về danh sách</Link></main>}
 const status=(await searchParams).status;
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · MISSION</p><h1>{state.title}</h1>
 <p>{state.stepIndex}/{state.stepCount} bước hoàn thành</p><progress aria-label="Tiến độ nhiệm vụ" value={state.stepIndex} max={state.stepCount}/>
 {status&&<p className="notice" role="alert">Chưa ghi nhận yêu cầu mới. Tiến độ hiện tại đã được tải lại.</p>}
 {state.lastCorrect!==null&&<p role="status" className="notice">{state.writingLab?(state.lastCorrect?'Câu trước: khớp mẫu đã duyệt.':'Câu trước: chưa khớp mẫu đã duyệt; cách viết khác có thể vẫn đúng.'):(state.lastCorrect?'Câu trước: chính xác.':'Câu trước: chưa chính xác. Cần luyện tập thêm.')}</p>}
 {state.lastExplanation&&<p className="notice" role="status">Giải thích: {state.lastExplanation}</p>}
 {state.completed?<section className="tile"><h2>Hoàn thành nhiệm vụ!</h2><p>Đã ghi nhận tiến độ và 1 điểm tham gia. Kết quả này không xác định trình độ CEFR.</p>{state.listeningLab&&<details><summary>Xem lời thoại</summary><p lang="en">{missionTranscript}</p><p>Seven thirty: 7 giờ 30. Front gate: cổng chính.</p></details>}{state.writingLab&&<details><summary>Xem câu mẫu và giải thích</summary>{writingMissionQuestions.map(q=><div key={q.prompt}><p lang="en">{q.acceptedAnswers[0]}</p><p>{q.explanation}</p></div>)}</details>}</section>:
 state.exercise&&<section>{!state.listeningLab&&!state.writingLab&&missionWorldEnabled(process.env)&&<WorldLab missionPreview/>}<div className="tile">{state.listeningLab?<><h2>Nghe thông báo</h2><p>Nghe lại nếu cần rồi chọn câu trả lời.</p><audio controls preload="metadata" aria-label="Thông báo tiếng Anh" src="/listening-lab/school-bus.ogg" style={{width:'100%'}}/></>:<><h2>{state.exercise.taskKind==='reading-comprehension'?'Đọc đoạn văn':'Đọc tình huống'}</h2>{state.passage!==state.exercise.prompt&&<p className="studio-passage">{state.passage}</p>}</>}{state.exercise.taskKind&&<p className="eyebrow">{TASK_KINDS[state.exercise.taskKind].label}</p>}<h2>{state.exercise.prompt}</h2>
 <form action={answerAction}>
 <input type="hidden" name="sessionId" value={id}/><input type="hidden" name="expectedRevision" value={state.revision}/><input type="hidden" name="idempotencyKey" value={randomUUID()}/>
 {state.exercise.type==='cloze-choice'?<ClozeChoiceResponse key={state.exercise.id+':'+state.revision} exercise={state.exercise}/>:state.exercise.type==='multi-blank'?<MultiBlankResponse key={state.exercise.id+':'+state.revision} exercise={state.exercise}/>:isStructured(state.exercise.type)?<StructuredResponse key={state.exercise.id+':'+state.revision} exercise={state.exercise}/>:<>{state.exercise.type==='single-choice'?<fieldset><legend>Chọn một đáp án</legend>{state.exercise.options.map(o=><label className="choice" key={o.id}><input type="radio" name="response" value={o.id} required/>{o.label}</label>)}</fieldset>:
 <label>Câu trả lời{state.writingLab?<textarea key={state.revision} name="response" lang="en" rows={3} required maxLength={500} autoComplete="off"/>:<input name="response" required maxLength={500} autoComplete="off"/>}</label>}
 <button>Gửi câu trả lời</button></>}</form></div></section>}
 <Link href="/learn">Về danh sách nhiệm vụ</Link></main>
}
