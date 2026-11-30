// Synthetic microbenchmark: measures the pure planner only, never API or database latency.
import {performance} from 'node:perf_hooks';
import {planLearning} from '../src/modules/mastery/adaptive-planner.mjs';
import {summarizeObjectiveEvidence} from '../src/modules/mastery/objective-evidence.mjs';
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
function fixture(size,width){
 const learnerId=uid(1),objectives=[],summaries=[];
 for(let i=0;i<size;i++){
  const objectiveId=uid(1000+i);
  const prerequisiteIds=Array.from({length:Math.min(i,width)},(_,j)=>uid(1000+i-j-1));
  objectives.push({objectiveId,order:i,available:true,prerequisiteIds});
  const rows=[{attemptId:uid(2000+i),learnerId,objectiveId,exerciseVersionId:uid(3000+i),support:'independent',correct:i%2===0}];
  summaries.push(summarizeObjectiveEvidence(rows,{learnerId,objectiveId}));
 }
 return {objectives,summaries,clearedPrerequisiteIds:objectives.map(x=>x.objectiveId),limit:10};
}
const cases=[['50-chain',50,1],['500-chain',500,1],['500-dense-32',500,32]];
const results=[];
for(const [name,size,width] of cases){
 const input=fixture(size,width);
 for(let i=0;i<30;i++)planLearning(input);
 const durations=[];
 for(let i=0;i<200;i++){const t=performance.now();planLearning(input);durations.push(performance.now()-t);}
 durations.sort((a,b)=>a-b);
 results.push({name,objectives:size,maxPrerequisites:width,samples:durations.length,p50Ms:durations[99],p95Ms:durations[189],maxMs:durations[199]});
}
console.log(JSON.stringify({kind:'pure-synchronous-planner-only',node:process.version,platform:process.platform,arch:process.arch,warmups:30,results},null,2));
