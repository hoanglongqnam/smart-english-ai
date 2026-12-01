import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {learningEnabled} from '@/modules/missions/server';
import {vocabularyStudioLabLearner} from '@/modules/shared-learning/local-app-mode.mjs';
import {loadGarden} from '@/modules/garden/actions';
import type {GardenReply} from '@/modules/garden/contract';
export function vocabularyStudioEnabled(){
 return learningEnabled()&&Boolean(vocabularyStudioLabLearner(process.env));
}
export function vocabularyStudioVisible(userId:string){
 return vocabularyStudioEnabled()&&vocabularyStudioLabLearner(process.env)===userId.toLowerCase();
}
export async function loadVocabularyStudio():Promise<GardenReply|null>{
 if(!vocabularyStudioEnabled())return null;
 const actor=await verifiedActor();
 if(!vocabularyStudioVisible(actor.userId))return null;
 // Read the existing session snapshot. The existing shared Garden actions
 // reverify the actor and use the single authoritative FSRS write adapter.
 return loadGarden();
}
