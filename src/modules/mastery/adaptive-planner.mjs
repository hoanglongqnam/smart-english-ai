// Phase 05B lab-only deterministic recommendation contract.
// Caller must assemble trusted catalog, clearance and same-actor evidence.
// This module does not authenticate, unlock content, or grant mastery.
export const MAX_OBJECTIVES=500;
const MAX_ATTEMPTS=10000;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=x=>typeof x==='string'&&uuid.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=MAX_ATTEMPTS;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const fail=message=>{throw new TypeError(message);};
const lex=(a,b)=>a<b?-1:a>b?1:0;
function validateSummary(s,objectiveId){
 if(!exact(s,['model','objectiveId','uniqueAttempts','counts','coverage','mastery','transfer','status'])||
 s.model!=='objective-evidence-v1'||s.objectiveId!==objectiveId||s.mastery!=='unknown'||s.transfer!=='unknown'||!count(s.uniqueAttempts))fail('invalid evidence summary');
 const c=s.counts,v=s.coverage;
 if(!exact(c,['independent','hinted','assisted','independentCorrect','independentIncorrect'])||
 !exact(v,['distinctExerciseVersions','correctOnly','incorrectOnly','mixed'])||
 !Object.values(c).every(count)||!Object.values(v).every(count)||
 c.independent+c.hinted+c.assisted!==s.uniqueAttempts||
 c.independentCorrect+c.independentIncorrect!==c.independent||
 v.correctOnly+v.incorrectOnly+v.mixed!==v.distinctExerciseVersions||
 v.correctOnly+v.mixed>c.independentCorrect||
 v.incorrectOnly+v.mixed>c.independentIncorrect||
 (c.independent===0)!==(v.distinctExerciseVersions===0)||
 (c.independentCorrect===0)!==(v.correctOnly+v.mixed===0)||
 (c.independentIncorrect===0)!==(v.incorrectOnly+v.mixed===0))fail('inconsistent evidence summary');
 const status=s.uniqueAttempts===0?'no-evidence':c.independent===0?'supported-evidence-only':'independent-practice-evidence';
 if(s.status!==status)fail('inconsistent evidence status');
 return s;
}
function recommendation(summary){
 if(!summary)return ['diagnostic','missing-evidence'];
 if(summary.status==='no-evidence')return ['diagnostic','no-evidence'];
 if(summary.counts.independentIncorrect>0)return ['review','independent-errors'];
 if(summary.counts.independent===0)return ['guided-practice','supported-evidence-only'];
 return ['transfer-practice','independent-correct-practice'];
}
const priority=Object.freeze({'review':0,'diagnostic':1,'guided-practice':2,'transfer-practice':3});
export function planLearning({objectives,summaries=[],clearedPrerequisiteIds=[],limit=3}={}){
 if(!Array.isArray(objectives)||objectives.length>MAX_OBJECTIVES||!Array.isArray(summaries)||summaries.length>MAX_OBJECTIVES||
 !Array.isArray(clearedPrerequisiteIds)||clearedPrerequisiteIds.length>MAX_OBJECTIVES||
 !Number.isSafeInteger(limit)||limit<1||limit>10)fail('invalid planner bounds');
 const graph=new Map();
 for(const o of objectives){
  if(!exact(o,['objectiveId','order','available','prerequisiteIds'])||!id(o.objectiveId)||graph.has(o.objectiveId)||
   !Number.isSafeInteger(o.order)||o.order<0||typeof o.available!=='boolean'||!Array.isArray(o.prerequisiteIds)||
   o.prerequisiteIds.length>32||!o.prerequisiteIds.every(id)||new Set(o.prerequisiteIds).size!==o.prerequisiteIds.length||
   o.prerequisiteIds.includes(o.objectiveId))fail('invalid objective catalog');
  graph.set(o.objectiveId,o);
 }
 for(const o of graph.values())for(const p of o.prerequisiteIds)if(!graph.has(p))fail('missing prerequisite catalog entry');
 // Validate the entire graph, even unavailable nodes.
 const visiting=new Set(),visited=new Set();
 function visit(key){
  if(visiting.has(key))fail('prerequisite cycle');
  if(visited.has(key))return;
  visiting.add(key);
  for(const p of graph.get(key).prerequisiteIds)visit(p);
  visiting.delete(key);visited.add(key);
 }
 for(const k of graph.keys())visit(k);
 const cleared=new Set();
 for(const p of clearedPrerequisiteIds){
  if(!id(p)||!graph.has(p)||cleared.has(p))fail('invalid progression clearance');
  cleared.add(p);
 }
 const evidence=new Map();
 for(const s of summaries){
  if(!s||!graph.has(s.objectiveId)||evidence.has(s.objectiveId))fail('unknown or duplicate objective evidence');
  evidence.set(s.objectiveId,validateSummary(s,s.objectiveId));
 }
 // Eligibility requires reviewed clearance of every ancestor, not a score-derived inference.
 const eligibility=new Map();
 function ancestorsClear(key){
  if(eligibility.has(key))return eligibility.get(key);
  const ok=graph.get(key).prerequisiteIds.every(p=>graph.get(p).available&&cleared.has(p)&&ancestorsClear(p));
  eligibility.set(key,ok);return ok;
 }
 const candidates=[];let blocked=0,unavailable=0;
 for(const o of graph.values()){
  if(!o.available){unavailable++;continue;}
  if(!ancestorsClear(o.objectiveId)){blocked++;continue;}
  const [action,reason]=recommendation(evidence.get(o.objectiveId));
  candidates.push({objectiveId:o.objectiveId,order:o.order,action,reason});
 }
 candidates.sort((a,b)=>priority[a.action]-priority[b.action]||a.order-b.order||lex(a.objectiveId,b.objectiveId));
 return {model:'adaptive-planner-v1',recommendations:candidates.slice(0,limit).map(({objectiveId,action,reason})=>({objectiveId,action,reason})),
 eligibleCount:candidates.length,blockedPrerequisiteCount:blocked,unavailableCount:unavailable,
 fallback:candidates.length?'none':blocked?'prerequisites-pending':'no-available-objectives'};
}
