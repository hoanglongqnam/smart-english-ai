// Azure response contract. No invented acoustic values or proficiency classification.
const score=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100?n:null;
const norm=s=>s.toLowerCase().replace(/[^a-z0-9']/g,'');
export function parsePronunciation(payload,reference){
 if(typeof reference!=='string'||reference.length>280||!reference.trim())throw new TypeError('invalid reference');
 const first=payload?.NBest?.[0],overall=first?.PronunciationAssessment??first;
 if(payload?.RecognitionStatus!=='Success'||score(overall?.AccuracyScore)===null||!Array.isArray(first.Words)||first.Words.length<1||first.Words.length>100)throw new Error('NO_ACOUSTIC_SCORES');
 const expected=reference.trim().split(/\s+/);
 const words=[];let cursor=0;
 for(const word of expected){
  const item=first.Words[cursor];
  if(!item||typeof item.Word!=='string'||norm(item.Word)!==norm(word)){
   // Ambiguous alignment must not attach another word's score to this word.
   words.push({word,accuracy:null,phonemes:[],status:'unmatched'});continue;
  }
  cursor++;
  const a=item.PronunciationAssessment??item;
  const accuracy=a.ErrorType==='Omission'||a.ErrorType==='Insertion'?null:score(a.AccuracyScore);
  const phonemes=accuracy===null||!Array.isArray(item.Phonemes)?[]:item.Phonemes.slice(0,20).flatMap(p=>typeof p?.Phoneme==='string'&&p.Phoneme.length<=20?[{sound:p.Phoneme,accuracy:score((p.PronunciationAssessment??p).AccuracyScore)}]:[]);
  words.push({word,accuracy,phonemes,status:accuracy===null?'unscored':'measured'});
 }
 if(!words.some(w=>w.accuracy!==null))throw new Error('NO_ALIGNED_SCORES');
 return {accuracy:score(overall.AccuracyScore),fluency:score(overall.FluencyScore),completeness:score(overall.CompletenessScore),prosody:score(overall.ProsodyScore),words};
}
// Accept canonical PCM WAV only: 16 kHz, mono, 16-bit, 0.5–20 seconds.
export function validatePcmWave(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<16044||bytes.length>640044)return false;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=(i,s)=>[...s].every((c,j)=>bytes[i+j]===c.charCodeAt(0));
 return tag(0,'RIFF')&&v.getUint32(4,true)===bytes.length-8&&tag(8,'WAVE')&&tag(12,'fmt ')&&v.getUint32(16,true)===16&&v.getUint16(20,true)===1&&v.getUint16(22,true)===1&&v.getUint32(24,true)===16000&&v.getUint32(28,true)===32000&&v.getUint16(32,true)===2&&v.getUint16(34,true)===16&&tag(36,'data')&&v.getUint32(40,true)===bytes.length-44&&(bytes.length-44)%2===0;
}
