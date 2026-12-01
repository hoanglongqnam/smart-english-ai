import Link from 'next/link';
import {notFound} from 'next/navigation';
import {writingStudioAllowed} from '@/modules/studios/writing-access';
import {writingTasks} from '@/modules/studios/writing-practice.mjs';
import WritingPractice from './practice';
export const dynamic='force-dynamic';
export default async function WritingStudio(){
 if(!await writingStudioAllowed())notFound();
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · WRITING STUDIO · LAB</p><h1>Writing Studio</h1><p>Lớp 6–7 · Mục tiêu A1–A2 · Từ câu đến đoạn văn</p><p className="notice">Bài luyện mẫu, dùng tình huống tưởng tượng. Không nhập tên thật, địa chỉ hoặc thông tin cá nhân. Bài viết không lưu vào hồ sơ học tập.</p>{writingTasks().map(task=><WritingPractice key={task.id} task={task}/>)}<Link href="/today">Về hành trình hôm nay</Link></main>;
}
