import Link from 'next/link';
import {notFound} from 'next/navigation';
import {speakingStudioAllowed} from '@/modules/studios/speaking-access';
import {speakingTasks} from '@/modules/studios/speaking-practice.mjs';
import Recorder from './recorder';
import PronunciationPreview from './pronunciation-preview';
export const dynamic='force-dynamic';
export default async function SpeakingStudio(){
 if(!await speakingStudioAllowed())notFound();
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · SPEAKING STUDIO · LAB</p><h1>Speaking Studio</h1><p>Lớp 6–7 · Mục tiêu A1 · Luyện phát âm và giao tiếp</p><p className="notice">Bài luyện tự kiểm tra, không đánh giá trình độ. Không nói thông tin cá nhân. Microphone chỉ bật khi em chủ động ghi âm.</p>{speakingTasks.map(task=><Recorder key={task.id} task={task}/>)}{process.env.PRONUNCIATION_LAB_MODE==='fixture'&&<PronunciationPreview/>}<Link href="/today">Về hành trình hôm nay</Link></main>;
}
