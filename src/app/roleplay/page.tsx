import Link from 'next/link';
import {notFound} from 'next/navigation';
import {roleplayActor} from '@/modules/companion/roleplay-access';
import {roleplayScenes} from '@/modules/companion/roleplay.mjs';
import Dialogue from './dialogue';
export const dynamic='force-dynamic';
export default async function Roleplay(){
 if(!await roleplayActor())notFound();
 return <main className="learning"><p className="eyebrow">ENGLISH QUEST · ROLEPLAY · LAB</p><h1>AI Roleplay</h1><p className="notice">Hội thoại mô phỏng theo kịch bản; chưa kết nối AI thật hoặc đánh giá ngữ nghĩa. Chỉ nhập câu nói tưởng tượng, không nhập thông tin cá nhân. Không lưu lịch sử học hoặc gửi đến dịch vụ bên ngoài.</p>{roleplayScenes().map(scene=><Dialogue key={scene.id} scene={scene}/>)}<Link href="/today">Về hành trình hôm nay</Link></main>
}
