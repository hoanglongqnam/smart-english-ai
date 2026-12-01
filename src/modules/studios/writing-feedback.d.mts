import type {GatewayConfig} from '../companion/gateway.mjs';
export const WRITING_FEEDBACK_RUBRIC:string;
export type WritingFeedback={rubric:string;source:'checklist'|'fixture'|'fallback';note:{criterion:string;quote:string;hint:string}|null};
export function createWritingFeedbackGateway(config:GatewayConfig):(draft:string,signal:AbortSignal)=>Promise<unknown>;
export function writingFeedback(draft:string,options?:{provider?:(draft:string,signal:AbortSignal)=>Promise<unknown>;timeoutMs?:number}):Promise<WritingFeedback>;
export const writingFixtureFetch:typeof fetch;
