import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {writingStudioLabLearner} from '../shared-learning/local-app-mode.mjs';
export function writingStudioVisible(userId:string){
 return writingStudioLabLearner(process.env)===userId.toLowerCase();
}
export async function writingStudioAllowed(){
 if(!writingStudioLabLearner(process.env))return false;
 try{const actor=await verifiedActor();return actor.isAnonymous===false&&writingStudioVisible(actor.userId)}catch{return false}
}
