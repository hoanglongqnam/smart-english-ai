import 'server-only';
import {learningEnabled,listMissions,objectiveEvidenceSummary,validId} from '../missions/server';
import {readingAssessmentVisible,readingAssessmentKeys,loadReadingAssessment} from '../studios/reading-assessment-server';
import {listeningMissionLabConfig,writingMissionLabConfig} from '../shared-learning/local-app-mode.mjs';
import {missionProgress,rootObjectiveSuggestion} from './journey-plan.mjs';
export type Journey=Awaited<ReturnType<typeof loadJourney>>;
export async function loadJourney(userId:string){
 if(!learningEnabled())return null;
 if(readingAssessmentVisible(userId)){
  try{
   const results=await Promise.allSettled(readingAssessmentKeys().map(loadReadingAssessment));
   const available=results.flatMap(x=>x.status==='fulfilled'&&x.value?[x.value]:[]);
   return {kind:'reading' as const,total:available.length,completed:available.filter(x=>x.session?.completed).length,partial:available.length!==results.length};
  }catch{return {kind:'unavailable' as const};}
 }
 try{
  const items=await listMissions();
  const progress=missionProgress(items);
  const pilots=[
   {config:listeningMissionLabConfig(process.env),objective:process.env.LISTENING_MISSION_LAB_OBJECTIVE,label:'Nghe'},
   {config:writingMissionLabConfig(process.env),objective:process.env.WRITING_MISSION_LAB_OBJECTIVE,label:'Viết'}
  ];
  const pilot=pilots.find(p=>p.config?.learnerId===userId.toLowerCase()&&items.some(m=>m.id===p.config?.missionId));
  let evidence:null|{label:string;independent:number;correct:number;action:ReturnType<typeof rootObjectiveSuggestion>}=null;
  if(pilot&&validId(pilot.objective)){
   try{
    const summary=await objectiveEvidenceSummary(pilot.objective);
    evidence={label:pilot.label,independent:summary.counts.independent,correct:summary.counts.independentCorrect,action:rootObjectiveSuggestion(summary)};
   }catch{/* progress remains available without inventing evidence */}
  }
  return {kind:'missions' as const,progress,evidence};
 }catch{return {kind:'unavailable' as const};}
}
