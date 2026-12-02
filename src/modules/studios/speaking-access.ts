import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {speakingStudioLabLearner} from '../shared-learning/local-app-mode.mjs';
export function speakingStudioVisible(userId:string){
 return speakingStudioLabLearner(process.env)===userId.toLowerCase();
}
export async function speakingStudioAllowed(){
 if(!speakingStudioLabLearner(process.env))return false;
 try{const actor=await verifiedActor();return actor.isAnonymous===false&&speakingStudioVisible(actor.userId)}catch{return false}
}
