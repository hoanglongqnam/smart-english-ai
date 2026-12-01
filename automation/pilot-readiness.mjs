// Read-only readiness assessment for the Master Plan. Never deploys, migrates,
// enables providers or treats candidate-supplied evidence as operator approval.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export const BUDGETS=Object.freeze({lcpP75Ms:2500,inpMs:200,cls:0.1,sceneBytes:3000000,apiReadP95Ms:500,plannerP95Ms:1500,activePhoneFps:30});
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const numeric=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const nonempty=s=>typeof s==='string'&&s.trim().length>0&&s.length<=300;
const requiredJobs=['app','contracts','database','release-gate'];
const humanGates=['content-rights','pedagogy','curriculum-alignment','child-privacy-guardian','retention-deletion','accessibility','security-review','backup-restore','rollback','pilot-learning-outcomes','phase09-rewards-review','phase09-daily-fsrs-review'];
const evidenceRecord=(record,head)=>record?.head===head&&record.status==='PASS'&&nonempty(record.ref)&&nonempty(record.reviewer);
function inventoryPass(inventory,head){
 if(!evidenceRecord(inventory,head))return false;
 const counts=inventory.counts??{};
 return integer(counts.missions)&&counts.missions>=12&&integer(counts.interactions)&&counts.interactions>=8&&integer(counts.concepts)&&counts.concepts>=50&&integer(counts.reviewedQuestions)&&counts.reviewedQuestions>=300&&integer(counts.worlds)&&counts.worlds>=1&&Array.isArray(inventory.skills)&&['reading','listening','writing','speaking'].every(skill=>inventory.skills.includes(skill))&&inventory.originalOrAuthorizedOnly===true&&inventory.deduplicated===true;
}
function measurementPass(name,m,head){
 if(!m||m.head!==head||!numeric(m.value)||!nonempty(m.ref)||!nonempty(m.method))return false;
 if(name==='activePhoneFps')return m.kind==='physical-phone-active'&&m.value>=BUDGETS[name]&&integer(m.samples)&&m.samples>=3;
 if(name==='lcpP75Ms'||name==='inpMs'||name==='cls')return m.kind==='representative-field'&&integer(m.samples)&&m.samples>0&&m.value<=BUDGETS[name];
 if(name==='sceneBytes')return m.kind==='production-build'&&integer(m.value)&&m.value>0&&m.value<=BUDGETS[name];
 return m.kind==='representative-pilot-load'&&integer(m.samples)&&m.samples>0&&m.value<=BUDGETS[name];
}
export function evaluatePilotReadiness(input){
 if(!input||!sha(input.head))throw new TypeError('exact candidate SHA required');
 const head=input.head,checks=[];
 const add=(id,pass,detail)=>checks.push({id,status:pass?'PASS':'HOLD',detail});
 const ci=input.ci;
 add('exact-ci',ci?.head===head&&integer(ci.runId)&&ci.runId>0&&integer(ci.attempt)&&ci.attempt>0&&Array.isArray(ci.jobs)&&ci.jobs.length===4&&requiredJobs.every(name=>ci.jobs.filter(j=>j?.name===name&&j.conclusion==='success').length===1),'Require all four named CI jobs on the reviewed SHA.');
 add('inventory',inventoryPass(input.inventory,head),'Reviewed, deduplicated and authorized content inventory: at least 12 missions, 8 interactions, 50 concepts, 300 questions, one world and four skills.');
 for(const name of Object.keys(BUDGETS))add('metric:'+name,measurementPass(name,input.measurements?.[name],head),'Require actual evidence with the correct measurement class and Master Plan budget.');
 for(const id of humanGates)add(id,evidenceRecord(input.reviews?.[id],head),'Require independent operator/reviewer evidence for this candidate.');
 const providers=input.providers;
 const disabled=evidenceRecord(providers?.disabled,head)&&providers?.mode==='disabled';
 const enabled=evidenceRecord(providers?.privacy,head)&&evidenceRecord(providers?.durableQuota,head)&&evidenceRecord(providers?.fallback,head)&&evidenceRecord(providers?.liveVerification,head)&&providers?.mode==='approved';
 add('provider-boundary',disabled||enabled,'AI/voice must remain demonstrably disabled or separately verified with privacy, durable quota, fallback and live evidence.');
 const blockers=checks.filter(c=>c.status==='HOLD').map(c=>c.id);
 return {head,decision:blockers.length?'HOLD':'READY_FOR_OPERATOR_REVIEW',checks,blockers,releaseAuthorized:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==3)throw new Error('usage: node automation/pilot-readiness.mjs <reviewed-evidence.json>');
  const result=evaluatePilotReadiness(JSON.parse(await readFile(process.argv[2],'utf8')));
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.decision==='HOLD'?2:0;
 }catch(error){console.error('HOLD:',error.message);process.exitCode=2;}
}
