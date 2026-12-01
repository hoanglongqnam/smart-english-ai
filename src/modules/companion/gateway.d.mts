export const MAX_HINT_TOKENS:number;
export function createHintGateway(options:{provider:'openrouter'|'9router-cloud'|'9router-local';model:string;apiKey:string;fetcher?:typeof fetch}):(request:{lessonId:string;stage:number;hints:string[]},signal:AbortSignal)=>Promise<number>;
