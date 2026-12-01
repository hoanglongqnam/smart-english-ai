import type {GatewayConfig} from './gateway.mjs';
export type RoleplayScene={id:string;title:string;level:string;role:string;opening:string;goal:string;hints:string[]};
export type RoleplayRequest={sceneId:string;turn:number;utterance:string};
export type RoleplayReply={turn:number;reply:string;source:'scripted'|'fixture'|'fallback';done:boolean};
type Provider=(request:RoleplayRequest,signal:AbortSignal)=>Promise<number>;
export function roleplayScenes():RoleplayScene[];
export function createRoleplayGateway(config:GatewayConfig):Provider;
export function roleplayTurn(options:RoleplayRequest&{provider?:Provider;timeoutMs?:number}):Promise<RoleplayReply>;
