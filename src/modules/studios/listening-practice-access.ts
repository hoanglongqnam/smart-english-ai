import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
export function listeningPracticeEnabled(){
 return process.env.ENABLE_LISTENING_PRACTICE_LAB==='1'&&!process.env.VERCEL&&process.env.LEARNING_DB_LOCAL_TEST==='1'&&/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL??'');
}
export async function listeningPracticeAllowed(){
 if(!listeningPracticeEnabled())return false;
 try{const actor=await verifiedActor();return actor.isAnonymous===false&&actor.userId.toLowerCase()===process.env.LISTENING_PRACTICE_LAB_LEARNER?.toLowerCase()}catch{return false}
}
