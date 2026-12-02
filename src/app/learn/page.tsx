import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {learningEnabled,listMissions,learningError,type MissionSummary} from '@/modules/missions/server';
import {startAction} from './actions';
import {filterMissionCatalog} from '@/modules/missions/catalog-filter.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default async function Learn({searchParams}:{searchParams:Promise<{status?:string;q?:string;filter?:string}>}){
 if(!learningEnabled())notFound();
 let items:MissionSummary[];
 try{items=await listMissions()}catch(e){if(learningError(e)==='auth')redirect('/login');return <main><h1>Nhiệm vụ học tập</h1><p role="alert">Chưa có quyền truy cập hoặc hệ thống chưa sẵn sàng.</p></main>}
 const params=await searchParams;
 const status=params.status;
 const catalog=filterMissionCatalog(items,params.q,params.filter);
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · 2D</p><h1>Chọn nhiệm vụ</h1>
 <p>Khám phá, luyện tập và hoàn thành từng bước. Điểm hoàn thành không phải chứng nhận CEFR.</p>
 {status&&<p role="alert" className="notice">Không thể bắt đầu nhiệm vụ. Hãy thử lại.</p>}
 <section className="tile" aria-label="Tìm và lọc nhiệm vụ"><form action="/learn" method="get">
 <label>Tìm nhiệm vụ<input type="search" name="q" defaultValue={catalog.query} maxLength={80} placeholder="Tên bài học"/></label>
 <label htmlFor="mission-status-filter">Trạng thái</label><select id="mission-status-filter" name="filter" defaultValue={catalog.filter}><option value="all">Tất cả ({catalog.counts.all})</option><option value="new">Chưa bắt đầu ({catalog.counts.new})</option><option value="active">Đang học ({catalog.counts.active})</option><option value="completed">Hoàn thành ({catalog.counts.completed})</option></select>
 <button type="submit">Lọc nhiệm vụ</button> <Link href="/learn">Xóa bộ lọc</Link>
 </form><p role="status">Hiển thị {catalog.visible.length}/{catalog.counts.all} nhiệm vụ</p></section>
 {items.length===0?<p>Chưa có nhiệm vụ được phát hành.</p>:catalog.visible.length===0?<p>Không tìm thấy nhiệm vụ phù hợp.</p>:null}
 <div className="tiles">{catalog.visible.map(m=><article className="tile" key={m.id}><h2>{m.title}</h2><p>{m.stepIndex}/{m.stepCount} bước · v{m.version}</p>
 {m.sessionId?<Link className="primary" href={'/learn/'+m.sessionId}>{m.completed?'Xem kết quả':'Tiếp tục'}</Link>:<form action={startAction}><input type="hidden" name="missionId" value={m.id}/><button>Bắt đầu</button></form>}
 </article>)}</div><Link href="/today">Về hành trình hôm nay</Link></main>
}
