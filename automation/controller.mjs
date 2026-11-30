// Read-only decision engine. No repository, workflow, credential or production writes.
import {pathToFileURL} from 'node:url';
export const REQUIRED=Object.freeze(['contracts','app','database','release-gate']);
const shaPattern=/^[a-f0-9]{40}$/;
const positive=x=>Number.isSafeInteger(x)&&x>0;
const validId=x=>typeof x==='string'&&/^[a-z0-9.-]+$/i.test(x);
const allowed='hoanglongqnam/smart-english-ai';
export function validateState(s){
 if(!s||s.schemaVersion!==1||s.repository!==allowed||s.branch!=='feat/learning-slice-batch-01'||s.pullRequest!==6||s.mode!=='lab-only'||!['01','02','03'].includes(s.batch)||s.maxFixes!==3||!Array.isArray(s.completed)||!Array.isArray(s.queue)||!s.active||!validId(s.active.id)||s.active.status!=='candidate'||!Number.isInteger(s.active.fixes)||s.active.fixes<0||s.active.fixes>3)throw new TypeError('invalid development state');
 if(s.completed.some(x=>!validId(x.id)||!shaPattern.test(x.sha)||!positive(x.ciRunId)||x.gate!=='PASS_LAB')||s.queue.some(x=>!validId(x.id)||typeof x.scope!=='string'||!x.scope.trim()||(Object.hasOwn(x,'manualGate')&&x.manualGate!==true)))throw new TypeError('invalid checkpoint');
 const ids=[...s.completed.map(x=>x.id),s.active.id,...s.queue.map(x=>x.id)];
 if(new Set(ids).size!==ids.length)throw new TypeError('duplicate checkpoint');
 if(s.hold!==null&&(typeof s.hold!=='string'||!s.hold.trim()))throw new TypeError('invalid hold');
 return s;
}
const out=(action,reason,extra={})=>({action,reason,...extra});
export function decide(s,{pr,runs,jobs}){
 validateState(s);
 if(s.hold)return out('HOLD',s.hold);
 if(!pr||pr.number!==s.pullRequest||pr.head?.ref!==s.branch||pr.head?.repo?.full_name!==s.repository||pr.base?.ref!=='main'||pr.state!=='open'||pr.draft!==true||!shaPattern.test(pr.head?.sha))return out('HOLD','unexpected PR identity, state or head');
 if(pr.mergeable===false)return out('HOLD','merge conflict');
 if(pr.mergeable!==true)return out('WAIT','mergeability not resolved');
 const head=pr.head.sha;
 if(!Array.isArray(runs))return out('HOLD','missing CI runs');
 const exact=runs.filter(r=>r.name==='Smart English CI'&&r.head_sha===head&&r.workflow_id===435492867&&r.event==='pull_request'&&Array.isArray(r.pull_requests)&&r.pull_requests.some(p=>p.number===s.pullRequest));
 exact.sort((a,b)=>b.id-a.id);
 const run=exact[0];
 if(!run)return out('WAIT','no exact PR-head workflow', {head});
 if(!positive(run.id)||!positive(run.run_attempt))return out('HOLD','invalid workflow identity');
 const meta={head,ciRunId:run.id,attempt:run.run_attempt,step:s.active.id};
 if(run.status!=='completed')return out('WAIT','CI in progress',meta);
 if(run.conclusion==='cancelled'||run.conclusion==='skipped'||run.conclusion==='neutral'||run.conclusion==='timed_out'||run.conclusion==='action_required')return out('HOLD','CI requires diagnosis; do not treat infrastructure status as code failure',meta);
 if(run.conclusion==='failure'){
  return s.active.fixes>=s.maxFixes?out('HOLD','fix budget exhausted',meta):out('FIX','read failing logs; preserve gates; one repair commit',{...meta,fixesRemaining:s.maxFixes-s.active.fixes});
 }
 if(run.conclusion!=='success'||!Array.isArray(jobs))return out('HOLD','unverified CI result',meta);
 for(const name of REQUIRED){
  const match=jobs.filter(j=>j.name===name&&j.run_id===run.id&&j.run_attempt===run.run_attempt);
  if(match.length!==1||match[0].status!=='completed'||match[0].conclusion!=='success')return out('HOLD','missing or nonpassing required job: '+name,meta);
 }
 const next=s.queue[0];
 if(!next||next.manualGate)return out('HOLD','manual acceptance required; record evidence without claiming phase completion',{...meta,gate:'PASS_LAB',next:next?.id??null});
 return out('ADVANCE','all four exact-head checks passed',{...meta,gate:'PASS_LAB',next:next.id});
}
async function api(path,token){
 const response=await fetch('https://api.github.com'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000),redirect:'error'});
 if(!response.ok)throw new Error('GitHub HTTP '+response.status);
 return response.json();
}
export async function inspectSnapshot(token,request=api){
 if(!token)throw new Error('GH_TOKEN required; read-only token sufficient.');
 const prefix='/repos/'+allowed;
 const pr=await request(prefix+'/pulls/6',token);
 if(!shaPattern.test(pr.head?.sha))throw new Error('invalid PR head');
 const content=await request(prefix+'/contents/docs/DEVELOPMENT_STATE.json?ref='+pr.head.sha,token);
 if(content.encoding!=='base64'||typeof content.content!=='string'||content.content.length>100000)throw new Error('invalid checkpoint transport');
 const s=validateState(JSON.parse(Buffer.from(content.content,'base64').toString('utf8')));
 const r=await request(prefix+'/actions/runs?head_sha='+pr.head.sha+'&event=pull_request&per_page=100',token);
 if(r.total_count>100||!Array.isArray(r.workflow_runs))throw new Error('ambiguous run pagination');
 const candidate=r.workflow_runs.filter(x=>x.name==='Smart English CI'&&x.workflow_id===435492867&&x.head_sha===pr.head.sha&&x.event==='pull_request'&&Array.isArray(x.pull_requests)&&x.pull_requests.some(p=>p.number===s.pullRequest)).sort((a,b)=>b.id-a.id)[0];
 let jobs=[];
 if(candidate?.status==='completed'&&candidate.conclusion==='success'&&positive(candidate.id)&&positive(candidate.run_attempt)){
  const j=await request(prefix+'/actions/runs/'+candidate.id+'/attempts/'+candidate.run_attempt+'/jobs?per_page=100',token);
  if(j.total_count>100||!Array.isArray(j.jobs))throw new Error('ambiguous job pagination');
  jobs=j.jobs;
 }
 const latest=await request(prefix+'/pulls/6',token);
 if(latest.head?.sha!==pr.head.sha)throw new Error('PR head changed during inspection');
 return {head:latest.head.sha,state:s,decision:decide(s,{pr:latest,runs:r.workflow_runs,jobs})};
}
export async function inspect(token,request=api){return (await inspectSnapshot(token,request)).decision;}
async function main(){console.log(JSON.stringify(await inspect(process.env.GH_TOKEN),null,2));}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('HOLD:',e.message);process.exitCode=1;});
