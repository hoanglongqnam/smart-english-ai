import 'server-only';
import {companionActor,companionVisible} from './access';
export function roleplayVisible(userId:string){return process.env.ENABLE_ROLEPLAY_LAB==='1'&&companionVisible(userId)}
export async function roleplayActor(){if(process.env.ENABLE_ROLEPLAY_LAB!=='1')return null;return companionActor()}
