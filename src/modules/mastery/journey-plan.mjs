import {planLearning} from './adaptive-planner.mjs';
// Presentation-only progress; never grants mastery, eligibility or a reward.
export function missionProgress(items){
 if(!Array.isArray(items)||items.length>100)throw new TypeError('invalid mission list');
 for(const m of items){
  if(!m||typeof m.id!=='string'||typeof m.title!=='string'||!Number.isInteger(m.stepCount)||m.stepCount<1||
   !Number.isInteger(m.stepIndex)||m.stepIndex<0||m.stepIndex>m.stepCount||
   typeof m.completed!=='boolean'||m.completed!==(m.stepIndex===m.stepCount)||
   (m.sessionId!==null&&typeof m.sessionId!=='string')||(!m.sessionId&&m.stepIndex>0))throw new TypeError('invalid mission progress');
 }
 const started=items.filter(m=>m.sessionId&&!m.completed);
 const next=started[0]??items.find(m=>!m.completed)??null;
 return {total:items.length,completed:items.filter(m=>m.completed).length,inProgress:started.length,next};
}
// Only for a server-bound, reviewed, prerequisite-free synthetic objective.
// A real curriculum must supply the reviewed DAG and clearance, not guess them.
export function rootObjectiveSuggestion(summary){
 const result=planLearning({objectives:[{objectiveId:summary.objectiveId,order:0,available:true,prerequisiteIds:[]}],summaries:[summary],limit:1});
 return result.recommendations[0]?.action??null;
}
