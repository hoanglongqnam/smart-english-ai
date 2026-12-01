import Link from 'next/link';
import {getQuestions,placementVersion,durationMs} from '@/modules/placement/preview.mjs';
import PlacementQuiz from './placement-quiz';
export default function PlacementPage(){
 return <main><Link href="/">← Trang chủ</Link><p className="eyebrow">ENGLISH QUEST · FOUNDATION PREVIEW</p><h1>Kiểm tra trình độ</h1><p>30 câu ngữ pháp trong 20 phút, gồm 10 câu dễ, 10 câu trung bình và 10 câu khó. Trả lời đúng câu khó được nhiều điểm hơn, tốc độ là điểm thưởng.</p><p className="notice">Kết quả chỉ gợi ý nhóm luyện tập, chưa xác định CEFR hoặc trình độ chính thức. Không lưu điểm hoặc hồ sơ học tập.</p><PlacementQuiz questions={getQuestions()} version={placementVersion} duration={durationMs}/></main>;
}
