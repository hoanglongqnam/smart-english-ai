import {TASK_KINDS} from '@/modules/exercises/task-kinds.mjs';
import {STRUCTURED_TYPES} from '@/modules/exercises/structured-contract.mjs';
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {studioEnabled,exerciseStudioOverview,studioErrorCode,type ExerciseStudioOverview} from '@/modules/studio/server';
import {exerciseAction} from './actions';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const structuredLabels={ 'multiple-answer':'Chọn nhiều đáp án','sentence-order':'Sắp xếp câu','matching':'Nối cặp','gapped-text':'Gapped Text' };
const labels:Record<string,string>={draft:'Chờ duyệt',approved:'Đã duyệt',rejected:'Đã từ chối',retired:'Đã thu hồi',unavailable:'Nguồn đã thu hồi'};
const notices:Record<string,string>={ok:'Đã xử lý yêu cầu.',invalid:'Dữ liệu chưa hợp lệ.',forbidden:'Không có quyền thực hiện.',conflict:'Phiên bản hoặc trạng thái không phù hợp.',unavailable:'Chức năng chưa sẵn sàng.'};
export default async function Exercises({searchParams}:{searchParams:Promise<{status?:string}>}){
 if(!studioEnabled())notFound();
 let data:ExerciseStudioOverview;
 try{data=await exerciseStudioOverview()}catch(e){if(studioErrorCode(e)==='auth')redirect('/login');return <main><h1>Ngân hàng câu hỏi</h1><p role="alert">Không có quyền truy cập hoặc hệ thống chưa sẵn sàng.</p></main>}
 const status=(await searchParams).status;
 const approved=data.exercises.filter(e=>e.status==='approved');
 return <main className="studio"><Link href="/studio">Về Content Studio</Link><h1>Ngân hàng câu hỏi</h1><p>Câu hỏi và đáp án phải được duyệt độc lập. Chỉ phiên bản hợp lệ mới được đưa vào nhiệm vụ.</p>
 {status&&Object.hasOwn(notices,status)&&<p role="status" className="notice">{notices[status]}</p>}
 <section><h2>Biên soạn câu hỏi</h2>{!data.publications.length?<p>Chưa có nguồn nội dung đang phát hành.</p>:
 (['choice','short','boolean'] as const).map(kind=><form key={kind} action={exerciseAction} aria-label={kind==='choice'?'Tạo trắc nghiệm':kind==='boolean'?'Tạo đúng sai':'Tạo câu trả lời ngắn'}>
 <h3>{kind==='choice'?'Trắc nghiệm 2–6 lựa chọn':kind==='boolean'?'Đúng / sai':'Câu trả lời ngắn'}</h3><input type="hidden" name="operation" value={kind}/>
 <label htmlFor={kind+'-publication'}>Nội dung nguồn</label><select id={kind+'-publication'} name="publicationId" required>{data.publications.map(p=><option key={p.id} value={p.id}>{p.title} · v{p.version}</option>)}</select>
 {kind!=='boolean'&&<><label htmlFor={kind+'-task-kind'}>Dạng bài</label><select id={kind+'-task-kind'} name="taskKind"><option value="">Thông thường</option>{Object.entries(TASK_KINDS).filter(([key,v])=>key!=='true-false'&&v.interaction===(kind==='choice'?'single-choice':'short-answer')).map(([key,v])=><option key={key} value={key}>{v.label}</option>)}</select></>}
 <label>Mã câu hỏi<input name="code" required maxLength={80} pattern={"[a-z0-9][a-z0-9\\-]{1,79}"}/></label>
 <label>Phiên bản<input name="version" type="number" required min={1} max={2147483647} defaultValue={1}/></label>
 <label>Câu hỏi<textarea name="prompt" required maxLength={1000}/></label>
 {kind==='choice'&&<p>Đọc hiểu: chọn nguồn đã phát hành có mục tiêu đọc; câu hỏi và đáp án phải dựa vào chính đoạn đọc đó. Người duyệt sẽ thấy đoạn đọc gắn với phiên bản câu hỏi.</p>}
 {kind==='choice'?<>{['A','B','C','D','E','F'].map((letter,i)=><label key={letter}>Lựa chọn {letter}<input name={'option'+letter} required={i<2} maxLength={300}/></label>)}<label htmlFor="correct-option">Đáp án đúng</label><select id="correct-option" name="correct">{['A','B','C','D','E','F'].map(letter=><option key={letter} value={'option-'+letter.toLowerCase()}>{letter}</option>)}</select></>:kind==='boolean'?<><label htmlFor="boolean-correct">Đáp án đúng</label><select id="boolean-correct" name="correct"><option value="true">True</option><option value="false">False</option></select></>:<><p>Với dạng điền từ, đánh dấu đúng một chỗ trống bằng ba dấu gạch dưới (___). Với dạng từ, ghi rõ từ gốc trong câu hỏi. Với Trios, ghi ba chỗ trống ___ dùng chung một từ. Viết lại câu, nối câu và sửa lỗi sai cần liệt kê các đáp án tương đương đã được kiểm duyệt.</p><label>Đáp án chấp nhận (mỗi dòng một đáp án)<textarea name="answers" required maxLength={8016} rows={4}/></label></>}
 <button>Tạo câu hỏi nháp</button></form>)}
 {data.publications.length>0&&STRUCTURED_TYPES.map(kind=><form key={kind} action={exerciseAction} aria-label={'Tạo '+structuredLabels[kind]}>
 <h3>{structuredLabels[kind]}</h3><input type="hidden" name="operation" value={kind}/>
 <label htmlFor={kind+'-publication'}>Nội dung nguồn</label><select id={kind+'-publication'} name="publicationId" required>{data.publications.map(p=><option key={p.id} value={p.id}>{p.title} · v{p.version}</option>)}</select>
 <label>Mã câu hỏi<input name="code" required maxLength={80} pattern={"[a-z0-9][a-z0-9\\-]{1,79}"}/></label>
 <label>Phiên bản<input name="version" type="number" required min={1} max={2147483647} defaultValue={1}/></label>
 <label>Câu hỏi<textarea name="prompt" required maxLength={1000}/></label>
 {kind==='matching'&&<label>Vế trái (mỗi dòng một mục)<textarea name="leftItems" required maxLength={1806} rows={4}/></label>}
 <label>{kind==='matching'?'Vế phải (mỗi dòng một mục)':'Các mục (mỗi dòng một mục)'}<textarea name="items" required maxLength={1806} rows={5}/></label>
 <p>{kind==='gapped-text'?'Đánh dấu 2–4 khoảng trống bằng ___. Nhập các câu theo từng dòng, tối đa 6 câu, có ít nhất một câu nhiễu.':'Nhập 2–6 mục theo thứ tự hiển thị, không để thứ tự đáp án quá dễ đoán. Đánh số từ 1.'}</p>
 <label>Chỉ số đáp án<input name="solution" required maxLength={32} placeholder={kind==='multiple-answer'?'1 3':kind==='gapped-text'?'2 1':'2 1 3'}/></label>
 <p>{kind==='multiple-answer'?'Các số đúng, cách nhau bằng khoảng trắng.':kind==='matching'?'Chỉ số vế phải tương ứng với từng vế trái, theo thứ tự từ trên xuống.':kind==='gapped-text'?'Chỉ số câu đúng cho mỗi khoảng trống, theo thứ tự. Không dùng lại một câu.':'Thứ tự đúng của toàn bộ mục, cách nhau bằng khoảng trắng.'}</p>
 <button>Tạo câu hỏi nháp</button></form>)}
 {data.publications.length>0&&<form action={exerciseAction} aria-label="Tạo điền nhiều chỗ trống">
 <h3>Điền nhiều chỗ trống / Open Cloze</h3><input type="hidden" name="operation" value="multi-blank"/>
 <label htmlFor="multi-blank-publication">Nội dung nguồn</label><select id="multi-blank-publication" name="publicationId" required>{data.publications.map(p=><option key={p.id} value={p.id}>{p.title} · v{p.version}</option>)}</select>
 <label htmlFor="multi-blank-kind">Dạng bài</label><select id="multi-blank-kind" name="taskKind"><option value="">Điền nhiều chỗ trống</option><option value="open-cloze">Open Cloze</option></select>
 <label>Mã câu hỏi<input name="code" required maxLength={80} pattern={"[a-z0-9][a-z0-9\\-]{1,79}"}/></label>
 <label>Phiên bản<input name="version" type="number" required min={1} max={2147483647} defaultValue={1}/></label>
 <label>Câu hỏi<textarea name="prompt" required maxLength={1000}/></label>
 <p>Dùng 2–4 dấu ___ trong câu hoặc đoạn văn theo thứ tự. Mỗi ô có 1–8 đáp án được chấp nhận, mỗi đáp án tối đa 60 ký tự. Mỗi dòng là một đáp án.</p>
 {[1,2,3,4].map(i=><label key={i}>Đáp án ô {i}<textarea name={'slot'+i} required={i<=2} maxLength={488} rows={3}/></label>)}
 <button>Tạo câu hỏi nháp</button></form>}
 {data.publications.length>0&&<form action={exerciseAction} aria-label="Tạo Cloze Choice">
 <h3>Cloze Choice – chọn đáp án theo từng ô</h3><input type="hidden" name="operation" value="cloze-choice"/>
 <label htmlFor="cloze-choice-publication">Nội dung nguồn</label><select id="cloze-choice-publication" name="publicationId" required>{data.publications.map(p=><option key={p.id} value={p.id}>{p.title} · v{p.version}</option>)}</select>
 <label>Mã câu hỏi<input name="code" required maxLength={80} pattern={"[a-z0-9][a-z0-9\\-]{1,79}"}/></label>
 <label>Phiên bản<input name="version" type="number" required min={1} max={2147483647} defaultValue={1}/></label>
 <label>Câu hỏi<textarea name="prompt" required maxLength={1000}/></label>
 <p>Dùng 2–4 dấu ___; mỗi ô có 2–6 lựa chọn, mỗi dòng một lựa chọn.</p>
 {[1,2,3,4].map(i=><label key={i}>Lựa chọn ô {i}<textarea name={'choices'+i} required={i<=2} maxLength={1806} rows={4}/></label>)}
 <label>Chỉ số đáp án<input name="solution" required maxLength={32} placeholder="2 1"/></label>
 <p>Nhập một chỉ số đúng cho mỗi ô, theo thứ tự, cách nhau bằng khoảng trắng.</p>
 <button>Tạo câu hỏi nháp</button></form>}</section>
 <section><h2>Hàng đợi câu hỏi</h2><p>Tối đa 100 phiên bản theo quyền truy cập.</p><div className="studio-list">
 {data.exercises.map(e=><article className="tile" key={e.id}><p className="eyebrow">{e.code} · v{e.version} · {labels[e.status]??e.status}</p><h3>{e.exercise.prompt}</h3>{e.exercise.taskKind&&<p>{TASK_KINDS[e.exercise.taskKind]?.label}</p>}{e.exercise.taskKind==='reading-comprehension'&&e.readingPassage&&<div><p className="eyebrow">Đoạn đọc đã phát hành</p><p className="studio-passage">{e.readingPassage}</p></div>}
 {e.exercise.options.map(o=><p key={o.id}>{o.label}{e.answerKey.correctOptionId===o.id?' (đúng)':''}</p>)}
 {e.exercise.leftItems&&<p>Vế trái: {e.exercise.leftItems.map(o=>o.label).join(' / ')}</p>}
 {e.answerKey.correctOptionIds&&<p>Đáp án đúng: {e.answerKey.correctOptionIds.map(id=>e.exercise.options.find(o=>o.id===id)?.label).join(' / ')}</p>}
 {e.answerKey.correctOrder&&<p>Thứ tự đúng: {e.answerKey.correctOrder.map(id=>e.exercise.options.find(o=>o.id===id)?.label).join(' → ')}</p>}
 {e.answerKey.correctGaps&&<p>Thứ tự câu điền: {e.answerKey.correctGaps.map(id=>e.exercise.options.find(o=>o.id===id)?.label).join(' → ')}</p>}
 {e.answerKey.correctMatches&&<p>Cặp đúng: {e.answerKey.correctMatches.map((id,i)=>(e.exercise.leftItems?.[i]?.label??'')+' → '+(e.exercise.options.find(o=>o.id===id)?.label??'')).join(' / ')}</p>}
 {e.exercise.slots&&e.exercise.slots.map((slot,i)=><div key={i}><p>Ô {i+1}</p>{slot.map(o=><p key={o.id}>{o.label}{e.answerKey.correctSlots?.[i]===o.id?' (đúng)':''}</p>)}</div>)}
 {e.answerKey.acceptedSlots&&e.answerKey.acceptedSlots.map((answers,i)=><p key={i}>Ô {i+1}: {answers.join(' / ')}</p>)}
 {e.answerKey.acceptedAnswers&&<p className="studio-passage">Đáp án: {e.answerKey.acceptedAnswers.join(' / ')}</p>}
 {data.role==='admin'&&!e.own&&e.status==='draft'&&<form action={exerciseAction}><input type="hidden" name="operation" value="review"/><input type="hidden" name="exerciseId" value={e.id}/><label htmlFor={'review-'+e.id}>Quyết định</label><select id={'review-'+e.id} name="decision"><option value="approve">Phê duyệt</option><option value="reject">Từ chối</option></select><label>Ghi chú<textarea name="note" required maxLength={1000}/></label><button>Duyệt câu hỏi</button></form>}
 {data.role==='admin'&&e.status==='approved'&&<form action={exerciseAction}><input type="hidden" name="operation" value="retire"/><input type="hidden" name="exerciseId" value={e.id}/><label>Lý do thu hồi<textarea name="note" required maxLength={1000}/></label><button>Thu hồi câu hỏi</button></form>}</article>)}</div></section>
 {data.role==='admin'&&<section><h2>Ghép nhiệm vụ 2D</h2><p>Phiên bản giao diện đầu tiên hỗ trợ 1–4 bước theo thứ tự.</p>
 {approved.length>0&&<form action={exerciseAction} aria-label="Tạo nhiệm vụ"><input type="hidden" name="operation" value="mission"/><label>Mã nhiệm vụ<input name="code" required maxLength={80} pattern={"[a-z0-9][a-z0-9\\-]{1,79}"}/></label><label>Phiên bản<input name="version" type="number" required min={1} max={2147483647} defaultValue={1}/></label><label>Tên nhiệm vụ<input name="title" required maxLength={200}/></label>
 {[1,2,3,4].map(i=><div key={i}><label htmlFor={'step-'+i}>Bước {i}</label><select id={'step-'+i} name={'step'+i} required={i===1}><option value="">Chọn câu hỏi</option>{approved.map(e=><option key={e.id} value={e.id}>{e.code} v{e.version} · {e.exercise.prompt}</option>)}</select></div>)}<button>Phát hành nhiệm vụ</button></form>}
 <div className="studio-list">{data.missions.map(m=><article className="tile" key={m.id}><h3>{m.title}</h3><p>{m.code} · v{m.version} · {m.stepCount} bước · {m.available?'Khả dụng':'Đã ngừng phục vụ'}</p></article>)}</div></section>}
 </main>
}
