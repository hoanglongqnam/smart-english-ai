import type {TransactionSql} from 'postgres';
import type {Receipt} from '../missions/attempt-service.mjs';
type Result={attempt:Receipt;recall:unknown};
export function createReadingAssessmentAdapter(options:{
 transaction:(fn:(sql:TransactionSql)=>Promise<Result>)=>Promise<Result>;
 verifyActor:()=>Promise<{userId:string;sessionId:string;isAnonymous:false}|null>;
 clock:()=>string;
 exerciseVersionId:string;
}):(input:unknown)=>Promise<Result>;
