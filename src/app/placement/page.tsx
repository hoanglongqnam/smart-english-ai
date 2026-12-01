import Link from 'next/link';
import {getQuestions} from '@/modules/placement/preview.mjs';
import PlacementQuiz from './placement-quiz';
export default function PlacementPage(){
 return <main><Link href="/">← Trang chủ</Link><p className="eyebrow">ENGLISH QUEST · FOUNDATION PREVIEW</p><h1>Kiểm tra trình độ</h1><p>Khám phá kiến thức ngữ pháp của bạn qua 12 câu hỏi ngắn. Không giới hạn thời gian, không áp lực điểm số.</p><p className="notice">Bài mẫu chưa qua hiệu chuẩn, không xác định CEFR hay trình độ chính thức. Không lưu điểm hoặc hồ sơ học tập.</p><PlacementQuiz questions={getQuestions()}/></main>;
}
