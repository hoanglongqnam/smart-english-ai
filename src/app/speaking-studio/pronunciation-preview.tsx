import {parsePronunciation} from '@/modules/studios/pronunciation.mjs';
import {sampleReference,sampleResponse} from '@/modules/studios/pronunciation-fixture.mjs';
export default function PronunciationPreview(){
 const result=parsePronunciation(sampleResponse,sampleReference);
 return <section className="tile" aria-labelledby="pronunciation-demo">
 <h2 id="pronunciation-demo">Minh họa phản hồi phát âm</h2>
 <p className="notice">Dữ liệu mô phỏng cố định, không phải kết quả ghi âm của em. Chưa kết nối Azure Speech.</p>
 <details><summary>Xem ví dụ phản hồi</summary><p lang="en">{sampleReference}</p>
 <dl><dt>Độ chính xác (mẫu)</dt><dd>{result.accuracy}/100</dd><dt>Độ trôi chảy (mẫu)</dt><dd>{result.fluency??'Chưa có dữ liệu'}</dd><dt>Độ đầy đủ (mẫu)</dt><dd>{result.completeness??'Chưa có dữ liệu'}</dd><dt>Ngữ điệu (mẫu)</dt><dd>{result.prosody??'Chưa có dữ liệu'}</dd></dl>
 <ul>{result.words.map((word,i)=><li key={i}><span lang="en">{word.word}</span> — {word.accuracy??'Chưa có điểm'}{word.phonemes.map((p,j)=><span key={j}> · /{p.sound}/: {p.accuracy??'Chưa có điểm'}</span>)}</li>)}</ul>
 <p>Điểm phát âm tự động không xác định trình độ CEFR. Hãy nghe mẫu, luyện lại và tự kiểm tra.</p></details>
 </section>;
}
