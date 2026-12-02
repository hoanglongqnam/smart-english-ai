import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
export function listeningPracticeEnabled(){
 return process.env.ENABLE_LISTENING_PRACTICE_LAB==='1'&&!process.env.VERCEL&&process.env.LEARNING_DB_LOCAL_TEST==='1'&&/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL??'');
}
export function listeningPracticeVisible(userId:string){
 return listeningPracticeEnabled()&&userId.toLowerCase()===process.env.LISTENING_PRACTICE_LAB_LEARNER?.toLowerCase();
}
export async function listeningPracticeAllowed(){
 if(!listeningPracticeEnabled())return false;
 try{const actor=await verifiedActor();return actor.isAnonymous===false&&listeningPracticeVisible(actor.userId)}catch{return false}
}
