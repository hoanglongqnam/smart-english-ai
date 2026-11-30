import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {learningEnabled,listMissions,learningError,type MissionSummary} from '@/modules/missions/server';
import {startAction} from './actions';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default async function Learn({searchParams}:{searchParams:Promise<{status?:string}>}){
 if(!learningEnabled())notFound();
 let items:MissionSummary[];
 try{items=await listMissions()}catch(e){if(learningError(e)==='auth')redirect('/login');return <main><h1>Nhiệm vụ học tập</h1><p role="alert">Chưa có quyền truy cập hoặc hệ thống chưa sẵn sàng.</p></main>}
 const status=(await searchParams).status;
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · 2D</p><h1>Chọn nhiệm vụ</h1>
 <p>Khám phá, luyện tập và hoàn thành từng bước. Điểm hoàn thành không phải chứng nhận CEFR.</p>
 {status&&<p role="alert" className="notice">Không thể bắt đầu nhiệm vụ. Hãy thử lại.</p>}
 {items.length===0&&<p>Chưa có nhiệm vụ được phát hành.</p>}
 <div className="tiles">{items.map(m=><article className="tile" key={m.id}><h2>{m.title}</h2><p>{m.stepIndex}/{m.stepCount} bước · v{m.version}</p>
 {m.sessionId?<Link className="primary" href={'/learn/'+m.sessionId}>{m.completed?'Xem kết quả':'Tiếp tục'}</Link>:<form action={startAction}><input type="hidden" name="missionId" value={m.id}/><button>Bắt đầu</button></form>}
 </article>)}</div><Link href="/today">Về hành trình hôm nay</Link></main>
}
