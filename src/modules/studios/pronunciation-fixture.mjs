// Explicitly fictional provider response, unrelated to any microphone recording.
export const sampleReference='I usually walk to school with my friends.';
export const sampleResponse={RecognitionStatus:'Success',NBest:[{PronunciationAssessment:{AccuracyScore:82,FluencyScore:78,CompletenessScore:100},Words:sampleReference.split(' ').map((word,i)=>({Word:word,PronunciationAssessment:{AccuracyScore:i===1?64:86,ErrorType:'None'},Phonemes:i===1?[{Phoneme:'uː',PronunciationAssessment:{AccuracyScore:64}}]:[]}))}]};
