export type CompanionLesson={id:string;title:string;prompt:string;goal:string};
export type GuideReply={stage:number;kind:'hint'|'example';text:string;explanation:string|null;source:'reviewed'|'selected'|'fallback'};
export function companionLessons():CompanionLesson[];
export function createLabQuota(options?:{limit?:number;windowMs?:number;maxKeys?:number;clock?:()=>number}):(key:string)=>boolean;
export function guide(options:{lessonId:string;stage:number;provider?:(request:{lessonId:string;stage:number;hints:string[]},signal:AbortSignal)=>Promise<number>;timeoutMs?:number}):Promise<GuideReply>;
