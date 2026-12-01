export const MAX_HINT_TOKENS:number;
export type GatewayConfig={provider:'openrouter'|'9router-cloud'|'9router-local';model:string;apiKey:string;fetcher?:typeof fetch};
export function createCompletionGateway(options:GatewayConfig):(request:{messages:{role:'system'|'user';content:string}[];maxTokens:number},signal:AbortSignal)=>Promise<string>;
export function createHintGateway(options:GatewayConfig):(request:{lessonId:string;stage:number;hints:string[]},signal:AbortSignal)=>Promise<number>;
