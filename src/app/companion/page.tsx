import Link from 'next/link';
import {notFound} from 'next/navigation';
import {companionActor} from '@/modules/companion/access';
import {companionLessons} from '@/modules/companion/guided.mjs';
import Lesson from './lesson';
export const dynamic='force-dynamic';
export default async function Companion(){
 if(!await companionActor())notFound();
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · COMPANION · LAB</p><h1>AI Companion</h1><p className="notice">Chế độ gợi mở bằng nội dung mẫu đã soạn, chưa kết nối mô hình AI. Không nhập dữ liệu cá nhân. Không ghi điểm hoặc đánh giá trình độ.</p>{companionLessons().map(lesson=><Lesson key={lesson.id} lesson={lesson}/>)}<Link href="/today">Về hành trình hôm nay</Link></main>;
}
