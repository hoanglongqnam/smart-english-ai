import 'server-only';
import {engagementMissionLabConfigs} from '../shared-learning/local-app-mode.mjs';
import {engagementActor} from './access';
import {listMissions,objectiveEvidenceSummary} from '../missions/server';
export async function recordedChallenges(){
 const actor=await engagementActor();if(!actor)return null;
 const configs=engagementMissionLabConfigs(process.env).filter(c=>c.learnerId===actor.userId.toLowerCase());
 if(!configs.length)return [];
 try{
  const missions=await listMissions();
  return await Promise.all(configs.flatMap(config=>{
   const mission=missions.find(m=>m.id===config.missionId);if(!mission)return [];
   return [async function(){
    let evidence:null|{independent:number;hinted:number;assisted:number;independentCorrect:number}=null;
    try{evidence=(await objectiveEvidenceSummary(config.objectiveId)).counts}catch{/* unavailable evidence remains unknown */}
    return {key:config.key,mission,evidence};
   }()];
  }));
 }catch{return null}
}
