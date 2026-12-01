export type PronunciationResult={accuracy:number;fluency:number|null;completeness:number|null;prosody:number|null;words:{word:string;accuracy:number|null;phonemes:{sound:string;accuracy:number|null}[];status:'unmatched'|'unscored'|'measured'}[]};
export function parsePronunciation(payload:unknown,reference:string):PronunciationResult;
export function validatePcmWave(bytes:unknown):boolean;
