import Link from 'next/link';
import {notFound} from 'next/navigation';
import {engagementActor} from '@/modules/engagement/access';
import {practiceSets} from '@/modules/engagement/practice.mjs';
import {engagementProjection} from '@/modules/engagement/projection.mjs';
import {loadJourney} from '@/modules/mastery/journey-server';
import {loadGarden} from '@/modules/garden/actions';
import Game from './game';
import {recordedChallenges} from '@/modules/engagement/recorded-server';
import {startAction} from '../learn/actions';
export const dynamic='force-dynamic';
export default async function Engagement(){
 const actor=await engagementActor();if(!actor)notFound();
 const [journey,garden,recorded]=await Promise.all([loadJourney(actor.userId),loadGarden(),recordedChallenges()]);
 const data=engagementProjection(journey,garden);
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · CHALLENGES · LAB</p><h1>Thử thách và hồ sơ học tập</h1><p className="notice">Luyện tập cá nhân bằng nội dung mẫu mới. Không multiplayer, không điểm năng lực từ trò chơi.</p>
 <section className="tile" aria-labelledby="daily-quest"><h2 id="daily-quest">Daily Quest — nhiệm vụ hôm nay</h2>{data.daily?<><p>Ngày học: {data.daily.day}</p><p>Điểm danh: {data.daily.checkedIn?'Đã hoàn thành':'Chưa hoàn thành'}</p><p>Ôn từ vựng: {data.daily.reviewCompleted?'Đã hoàn thành':'Chưa hoàn thành'}</p>{!data.daily.available&&<p>Vườn từ vựng chưa khả dụng.</p>}</>:<p>Chưa tải được trạng thái hôm nay.</p>}<Link href="/today">Mở Vườn từ vựng và điểm danh</Link>
 {data.missions?.next&&<p><Link href={data.missions.next.sessionId?'/learn/'+data.missions.next.sessionId:'/learn'}>Học tiếp: {data.missions.next.title}</Link></p>}</section>
 <section className="tile" aria-labelledby="recorded-challenges"><h2 id="recorded-challenges">Thử thách có ghi nhận</h2><p>Nhiệm vụ theo phiên, chấm phía server. Một điểm tham gia khi hoàn thành, không cộng lại khi xem kết quả.</p>
 {recorded===null?<p>Chưa tải được thử thách.</p>:recorded.length===0?<p>Chưa có nhiệm vụ thử thách khả dụng.</p>:recorded.map(({key,mission:m,evidence})=><article key={key}><h3>{m.title}</h3><p>{m.stepIndex}/{m.stepCount} bước</p>{m.sessionId?<Link href={'/learn/'+m.sessionId}>{m.completed?'Xem kết quả':'Tiếp tục thử thách'}</Link>:<form action={startAction}><input type="hidden" name="missionId" value={m.id}/><button>Bắt đầu thử thách</button></form>}{evidence&&<p>Bằng chứng nhiệm vụ: {evidence.independent} tự làm · {evidence.hinted} có gợi ý · {evidence.assisted} có hỗ trợ.</p>}</article>)}</section>
 {practiceSets().map(set=><Game key={set.id} set={set}/>)} 
 <section className="tile" aria-labelledby="portfolio"><h2 id="portfolio">Portfolio — hồ sơ học tập</h2>
 {data.missions?<p>{data.missions.completed}/{data.missions.total} nhiệm vụ khả dụng đã hoàn thành · {data.missions.inProgress} đang học dở.</p>:data.reading?<p>{data.reading.completed}/{data.reading.total} bài đọc khả dụng đã hoàn thành.{data.reading.partial?' Dữ liệu chưa đầy đủ.':''}</p>:<p>Chưa tải được tiến độ học tập.</p>}
 {data.evidence?<p>{data.evidence.label}: {data.evidence.correct}/{data.evidence.independent} câu tự làm khớp đáp án duyệt.</p>:<p>Chưa có bằng chứng kỹ năng riêng được hiển thị.</p>}
 <p>Chưa đủ bằng chứng xác định CEFR. Phản hồi AI mô phỏng không phải bằng chứng năng lực.</p>
 <h3>Phần thưởng từ hệ thống</h3>{data.rewards?<dl><dt>Giọt sương</dt><dd>{data.rewards.dew}</dd><dt>Chuỗi ngày</dt><dd>{data.rewards.streak}</dd><dt>Ngày tưới cây</dt><dd>{data.rewards.wateredDays}</dd></dl>:<p>Chưa tải được phần thưởng.</p>}
 <p>Chỉ hiển thị số liệu do Vườn từ vựng trả về. Không cộng thưởng từ lượt chơi tự do; nhiệm vụ có ghi nhận dùng phần thưởng Mission hiện có.</p></section>
 <Link href="/today">Về hành trình hôm nay</Link></main>
}
