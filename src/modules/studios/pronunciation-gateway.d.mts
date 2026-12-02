import type {PronunciationResult} from './pronunciation.mjs';
type Request={taskId:string;bytes:Uint8Array};
type Provider=(request:Request,signal:AbortSignal)=>Promise<PronunciationResult>;
export function createPronunciationGateway(config:{region:string;key:string;fetcher?:typeof fetch}):Provider;
export function assessWithFallback(provider:Provider,request:Request,timeoutMs?:number):Promise<{status:'available';result:PronunciationResult}|{status:'unavailable';result:null}>;
