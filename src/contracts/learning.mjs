export const CEFR_LEVELS=Object.freeze(['Pre-A1','A1','A2','B1','B2','C1','C2']);
export const SUPPORT_LEVELS=Object.freeze(['independent','hinted','assisted']);
export function validateEvidence(v){
 if(!v||typeof v!=='object'||Array.isArray(v))throw new TypeError('evidence');
 const keys=['attemptId','targetId','cefrTarget','support','modelVersion'];
 if(Object.keys(v).some(k=>!keys.includes(k)))throw new TypeError('unexpected field');
 for(const k of ['attemptId','targetId','modelVersion'])if(typeof v[k]!=='string'||!v[k].trim())throw new TypeError(k);
 if(!CEFR_LEVELS.includes(v.cefrTarget)||!SUPPORT_LEVELS.includes(v.support))throw new TypeError('target/support');
 return Object.freeze({...v});
}
export const unassessed=()=>({status:'insufficient_evidence',estimate:null});
