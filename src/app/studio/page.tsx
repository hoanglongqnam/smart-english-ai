import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {studioEnabled,studioOverview,studioErrorCode,type StudioOverview} from '@/modules/studio/server';
import {studioAction} from './actions';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const notices:Record<string,string>={ok:'Đã xử lý yêu cầu.',forbidden:'Bạn không có quyền thực hiện thao tác này.',conflict:'Phiên bản hoặc trạng thái không còn phù hợp. Hãy kiểm tra lại.',invalid:'Dữ liệu chưa hợp lệ.',unavailable:'Content Studio tạm thời chưa sẵn sàng.'};
const statuses:Record<string,string>={draft:'Nháp / chờ duyệt',approved:'Đủ hai lượt duyệt',published:'Đang phát hành',withdrawn:'Đã thu hồi',rejected:'Đã từ chối'};
export default async function StudioPage({searchParams}:{searchParams:Promise<{status?:string}>}){
 if(!studioEnabled())notFound();
 let data:StudioOverview;
 try{data=await studioOverview()}catch(e){
  if(studioErrorCode(e)==='auth')redirect('/login');
  return <main><h1>Content Studio</h1><p role="alert">{studioErrorCode(e)==='forbidden'?'Bạn không có quyền truy cập.':'Content Studio chưa sẵn sàng.'}</p></main>;
 }
 const status=(await searchParams).status;
 return <main className="studio">
  <p className="eyebrow">SMART ENGLISH AI · CONTENT STUDIO</p><h1>Biên soạn & kiểm duyệt</h1>
  <p>Vai trò: {data.role==='admin'?'Quản trị viên':'Biên soạn viên'}. Chỉ dùng nội dung tự biên soạn hoặc có quyền sử dụng.</p>
  {status&&Object.hasOwn(notices,status)&&<p className="notice" role="status">{notices[status]}</p>}
  <p><Link className="primary" href="/studio/exercises">Ngân hàng câu hỏi</Link></p>
  <section><h2>Tạo phiên bản nháp</h2>
  {data.sources.length===0||data.objectives.length===0?<p>Chưa có nguồn hoặc mục tiêu học tập. Cần thiết lập chương trình trước.</p>:
   <form action={studioAction}>
    <input type="hidden" name="operation" value="submit"/>
    <label>Mã nội dung<input name="itemCode" required pattern={"[a-z0-9][a-z0-9\\-]{1,79}"} maxLength={80}/></label>
    <label>Phiên bản<input name="version" type="number" min={1} max={2147483647} defaultValue={1} required/></label>
    <label htmlFor="studio-source">Nguồn</label><select id="studio-source" name="sourceId" required>{data.sources.map(s=><option key={s.id} value={s.id}>{s.title} — {s.rights_status}</option>)}</select>
    <label htmlFor="studio-objective">Mục tiêu học tập</label><select id="studio-objective" name="objectiveId" required>{data.objectives.map(o=><option key={o.id} value={o.id}>{o.target_cefr} · {o.skill} · {o.statement}</option>)}</select>
    <label>Tiêu đề<input name="title" required maxLength={200}/></label>
    <label>Nội dung<textarea name="body" rows={5} required maxLength={4000}/></label>
    <button>Tạo nháp</button>
   </form>}
  </section>
  <section><h2>Hàng đợi nội dung</h2><p>Hiển thị tối đa 100 phiên bản mới nhất theo quyền của bạn.</p>
   {data.revisions.length===0&&<p>Chưa có nội dung.</p>}
   <div className="studio-list">{data.revisions.map(r=><article className="tile" key={r.id}>
    <p className="eyebrow">{r.code} · v{r.version} · {statuses[r.status]??r.status}</p>
    <h3>{r.title}</h3><p className="studio-passage">{r.body}</p>
    <p>Sư phạm: {r.reviews.pedagogy??'chờ'} · Bản quyền: {r.reviews.rights??'chờ'}</p>
    {data.role==='admin'&&!r.own&&r.status==='draft'&&(['pedagogy','rights'] as const).filter(d=>!r.reviews[d]).map(d=><form action={studioAction} key={d}>
     <input type="hidden" name="operation" value="review"/><input type="hidden" name="revisionId" value={r.id}/><input type="hidden" name="dimension" value={d}/>
     <label htmlFor={`decision-${r.id}-${d}`}>{d==='pedagogy'?'Duyệt sư phạm':'Duyệt bản quyền'}</label><select id={`decision-${r.id}-${d}`} name="decision"><option value="approve">Phê duyệt</option><option value="reject">Từ chối</option></select>
     <label>Ghi chú<textarea name="note" required maxLength={1000}/></label><button>Gửi kiểm duyệt</button>
    </form>)}
    {data.role==='admin'&&!r.own&&r.status==='approved'&&<form action={studioAction}><input type="hidden" name="operation" value="publish"/><input type="hidden" name="revisionId" value={r.id}/><button>Xuất bản</button></form>}
    {data.role==='admin'&&r.status==='published'&&<form action={studioAction}><input type="hidden" name="operation" value="withdraw"/><input type="hidden" name="revisionId" value={r.id}/><label>Lý do thu hồi<textarea name="note" required maxLength={1000}/></label><button>Thu hồi nội dung</button></form>}
   </article>)}</div>
  </section>
 </main>;
}
