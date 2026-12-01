import type {TransactionSql} from 'postgres';
type Result={state:unknown;recall:unknown};
export function createGardenRecallAdapter(options:{
 transaction:(fn:(sql:TransactionSql)=>Promise<Result>)=>Promise<Result>;
 verifyActor:()=>Promise<{userId:string;sessionId:string;isAnonymous:false}|null>;
 clock:()=>string;
}):(input:unknown)=>Promise<Result>;
