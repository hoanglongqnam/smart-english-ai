export type Actor={userId:string;sessionId:string};
export type Attempt={sessionId:string;expectedRevision:number;idempotencyKey:string;response:string};
export type Receipt={attemptId:string;correct:boolean;revision:number;stepIndex:number;completed:boolean};
export function parseAttempt(input:unknown):Attempt;
export function createAttemptService(adapters:{
 verifySession:()=>Promise<(Actor&{isAnonymous:false})|null>;
 prepare:(actor:Actor,attempt:Attempt)=>Promise<unknown>;
 commit:(actor:Actor,attempt:Attempt,score:{exerciseId:string;correct:boolean;modelVersion:string})=>Promise<unknown>;
}):(input:unknown)=>Promise<Receipt>;
