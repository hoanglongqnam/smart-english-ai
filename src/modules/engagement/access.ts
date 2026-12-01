import 'server-only';
import {companionActor,companionVisible} from '../companion/access';
export function engagementVisible(userId:string){return process.env.ENABLE_ENGAGEMENT_LAB==='1'&&companionVisible(userId)}
export async function engagementActor(){if(process.env.ENABLE_ENGAGEMENT_LAB!=='1')return null;return companionActor()}
