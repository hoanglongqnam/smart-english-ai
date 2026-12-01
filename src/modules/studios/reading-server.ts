import 'server-only';
import {verifiedActor} from '@/infrastructure/supabase/verified-actor';
import {learningEnabled,learningDatabase} from '@/modules/missions/server';
import {readingStudioLabConfig} from '@/modules/shared-learning/local-app-mode.mjs';
import {assembleReadingCatalogEntry,type ReadingLearnerView} from './reading-catalog.mjs';
export function readingStudioEnabled(){return learningEnabled()&&Boolean(readingStudioLabConfig(process.env))}
export function readingStudioVisible(userId:string){return readingStudioEnabled()&&readingStudioLabConfig(process.env)?.learnerId===userId.toLowerCase()}
export async function loadReadingPreview():Promise<ReadingLearnerView|null>{
 const config=readingStudioLabConfig(process.env);
 if(!config||!learningEnabled())return null;
 const actor=await verifiedActor();
 if(actor.userId.toLowerCase()!==config.learnerId)return null;
 const sql=learningDatabase();
 const [{result}]=await sql<{result:unknown}[]>`select private.reading_catalog_entry(${actor.userId}::uuid,${actor.sessionId}::uuid,${config.exerciseId}::uuid) as result`;
 const {learnerView}=assembleReadingCatalogEntry(result);
 if(learnerView.exerciseVersionId!==config.exerciseId)throw new Error('READING_RESULT');
 return learnerView;
}
