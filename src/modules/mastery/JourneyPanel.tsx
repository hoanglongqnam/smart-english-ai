import Link from 'next/link';
import type {Journey} from './journey-server';
const advice={
 diagnostic:'Thử bài luyện đầu tiên để thu thập bằng chứng.',
 review:'Ôn lại những nội dung chưa khớp đáp án đã duyệt.',
 'guided-practice':'Luyện thêm với hướng dẫn trước khi tự làm.',
 'transfer-practice':'Thử vận dụng kiến thức vào một tình huống mới.'
};
export default function JourneyPanel({journey}:{journey:Journey}){
 if(!journey)return null;
 return <section className="tile" aria-labelledby="journey-heading"><h2 id="journey-heading">Tiến độ học tập</h2>
 {journey.kind==='unavailable'?<p>Chưa tải được tiến độ nhiệm vụ.</p>:journey.kind==='reading'?<>
 <p>{journey.completed}/{journey.total} bài đọc khả dụng đã hoàn thành.</p>
 {journey.partial&&<p>Một số bài đọc chưa khả dụng.</p>}
 <Link href="/reading-assessment">Mở bài luyện đọc</Link>
 </>:<>
 <p>{journey.progress.completed}/{journey.progress.total} nhiệm vụ khả dụng đã hoàn thành.</p>
 <p>{journey.progress.inProgress} nhiệm vụ đang học dở.</p>
 {journey.progress.total>0&&<progress aria-label="Tiến độ nhiệm vụ khả dụng" value={journey.progress.completed} max={journey.progress.total}/>}
 {journey.progress.next?<div><h3>Gợi ý học tiếp</h3><p>{journey.progress.next.title} — {journey.progress.next.stepIndex}/{journey.progress.next.stepCount} bước</p>
 {journey.progress.next.sessionId?<Link className="primary" href={'/learn/'+journey.progress.next.sessionId}>Tiếp tục nhiệm vụ đang học</Link>:<Link href="/learn">Chọn nhiệm vụ mới</Link>}</div>:<p>{journey.progress.total?'Đã hoàn thành các nhiệm vụ đang khả dụng.':'Chưa có nhiệm vụ khả dụng.'}</p>}
 {journey.evidence&&<div><h3>Gợi ý theo bằng chứng — {journey.evidence.label}</h3><p>{journey.evidence.correct}/{journey.evidence.independent} câu tự làm khớp đáp án đã duyệt.</p>{journey.evidence.action&&<p>{advice[journey.evidence.action]}</p>}<p>Đây là gợi ý luyện tập từ dữ liệu Lab, chưa xác định mức CEFR.</p></div>}
 </>}
 <p>Ôn từ vựng theo lịch của Vườn từ vựng bên dưới; luyện nói và bài viết tự do hiện là tự kiểm tra, không tính thành điểm năng lực.</p>
 </section>;
}
