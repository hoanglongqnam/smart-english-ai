import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {companionLabLearner} from '../shared-learning/local-app-mode.mjs';
export function companionVisible(userId:string){return companionLabLearner(process.env)===userId.toLowerCase()}
export async function companionActor(){
 if(!companionLabLearner(process.env))return null;
 try{const actor=await verifiedActor();return actor.isAnonymous===false&&companionVisible(actor.userId)?actor:null}catch{return null}
}
