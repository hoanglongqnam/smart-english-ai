import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import Garden from '@/modules/garden/Garden';
import type {GardenReply} from '@/modules/garden/contract';
import {learningError} from '@/modules/missions/server';
import {vocabularyStudioEnabled,loadVocabularyStudio} from '@/modules/studios/vocabulary-server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default async function VocabularyStudio(){
 if(!vocabularyStudioEnabled())notFound();
 let initial:GardenReply|null;
 try{initial=await loadVocabularyStudio()}catch(e){
  if(learningError(e)==='auth')redirect('/login');
  return <main className="learning"><h1>Vocabulary Studio</h1><p role="alert">Chưa thể đồng bộ phiên học từ vựng.</p><Link href="/today">Về hành trình hôm nay</Link></main>;
 }
 if(!initial)notFound();
 return <main className="learning">
  <p className="eyebrow">ENGLISH QUEST · VOCABULARY STUDIO · LAB</p>
  <h1>Luyện từ vựng</h1>
  <p>Học từ mới và ôn lại từ đến hạn. Chọn mức từ vựng phù hợp; đây không phải bài xác định trình độ CEFR.</p>
  <p className="notice">Studio và Vườn từ vựng dùng chung phiên học hôm nay, lịch ôn tập và phần thưởng. Bạn có thể chuyển giữa hai giao diện mà không cần làm lại.</p>
  <Garden initial={initial}/>
  <p><Link href="/today">Về hành trình hôm nay</Link></p>
 </main>;
}
