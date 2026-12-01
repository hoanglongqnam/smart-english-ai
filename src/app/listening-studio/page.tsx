import Link from 'next/link';
import {notFound} from 'next/navigation';
import {listeningPracticeAllowed} from '@/modules/studios/listening-practice-access';
import {listeningPracticeQuestions} from '@/modules/studios/listening-practice.mjs';
import Practice from './practice';
export const dynamic='force-dynamic';
export default async function ListeningStudio(){
 if(!await listeningPracticeAllowed())notFound();
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · LISTENING STUDIO · LAB</p><h1>Cuộc hẹn ở thư viện</h1><p>Lớp 6 · Mục tiêu A1 · Nghe hiểu chi tiết</p><p className="notice">Bài luyện thử với giọng đọc tổng hợp ngoại tuyến. Chưa phải bài đánh giá chính thức.</p><Practice questions={listeningPracticeQuestions()}/><Link href="/today">Về hành trình hôm nay</Link></main>;
}
