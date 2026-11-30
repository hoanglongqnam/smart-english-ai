// Trusted release policy. No cloud mutation, no credentials, no implicit approval.
export const TARGET=Object.freeze({repository:'hoanglongqnam/smart-english-ai',pr:6,supabaseRef:'jwvuphiogplyfwhodnpq',vercelProject:'prj_e7AO7ZRpZ3VJsT9mmYHOffWE6a2U',vercelTeam:'team_2SQzqYwfLe5Zp5DvFvFUFMf8',branch:'main'});
export const BASELINE=Object.freeze(['20261130102923','20261130110129','20261130111311','20261130112538']);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
const out=(action,reason,extra={})=>Object.freeze({action,reason,...extra});
const hold=reason=>out('HOLD',reason);
export function migrationVersions(rows){
 if(!Array.isArray(rows)||rows.some(r=>typeof r?.version!=='string'||!/^\d{14}$/.test(r.version)))throw new Error('unverified migration history');
 const versions=rows.map(r=>r.version).sort();
 if(new Set(versions).size!==versions.length)throw new Error('duplicate migration history');
 return versions;
}
// Approval must be supplied by a separate trusted operator, not candidate branch or agent output.
// A release plan cannot authorize production changes merely by setting a flag.
export function validatePlan(p){
 if(!p||p.repository!==TARGET.repository||p.pr!==TARGET.pr||p.supabaseRef!==TARGET.supabaseRef||p.vercelProject!==TARGET.vercelProject||p.vercelTeam!==TARGET.vercelTeam||p.environment!=='staging'||!sha(p.head)||!sha(p.base)||!sha(p.tree)||!positive(p.ciRunId)||!positive(p.ciAttempt)||!Array.isArray(p.migrations))throw new Error('invalid staging release plan');
 const expected=migrationVersions(p.migrations);
 if(!same(expected, p.migrations.map(m=>m.version))||!same(expected.slice(0,BASELINE.length),BASELINE)||p.migrations.some(m=>!digest(m.sha256)||!/^supabase\/migrations\/\d{14}_[a-z0-9_]+\.sql$/.test(m.path)||!m.path.startsWith('supabase/migrations/'+m.version+'_')))throw new Error('invalid ordered migration manifest');
 if(p.migrations.length<BASELINE.length)throw new Error('missing baseline migrations');
 return p;
}
function approvalMatches(p,a,now){
 return a?.decision==='GO_STAGING'&&a.repository===p.repository&&a.pr===p.pr&&a.head===p.head&&a.base===p.base&&a.tree===p.tree&&a.ciRunId===p.ciRunId&&a.ciAttempt===p.ciAttempt&&a.supabaseRef===p.supabaseRef&&a.vercelProject===p.vercelProject&&a.vercelTeam===p.vercelTeam&&a.environment==='staging'&&same(a.migrationDigests,p.migrations.map(m=>m.version+':'+m.sha256))&&positive(a.expiresAt)&&a.expiresAt>now&&a.expiresAt-now<=24*60*60*1000&&typeof a.reviewId==='string'&&a.reviewId.trim().length>0;
}
export function decideRelease(plan,evidence,now){
 const p=validatePlan(plan);
 if(!positive(now))throw new Error('trusted clock required');
 const e=evidence??{};
 if(!approvalMatches(p,e.approval,now))return hold('missing or stale exact-SHA staging approval');
 if(e.humanGates!=='PASS'||e.oldAppCompatible!==true||e.backupVerified!==true||e.rollbackReviewed!==true||e.appliedBytesVerified!==true)return hold('human, compatibility, backup, rollback or applied-byte evidence missing');
 const ci=e.ci;
 if(ci?.head!==p.head||ci.runId!==p.ciRunId||ci.attempt!==p.ciAttempt||ci.result!=='PASS_LAB'||ci.requiredJobs!==4)return hold('exact candidate CI not verified');
 const pr=e.pr;
 if(pr?.number!==p.pr||pr.repository!==p.repository||pr.head!==p.head||pr.base!==p.base||pr.tree!==p.tree)return hold('candidate, base or tree changed');
 if(e.supabase?.ref!==p.supabaseRef||e.supabase.status!=='ACTIVE_HEALTHY')return hold('wrong or unhealthy database target');
 let applied;
 try{applied=migrationVersions(e.supabase.migrations);}catch{return hold('unknown migration history');}
 const expected=p.migrations.map(m=>m.version);
 if(!same(applied,expected.slice(0,applied.length))||!same(applied.slice(0,BASELINE.length),BASELINE))return hold('cloud migration drift or incomplete baseline');
 const main=e.main;
 if(!sha(main?.sha)||!sha(main.tree))return hold('unknown main identity');
 if(pr.merged===false){
  if(main.sha!==p.base||pr.mergeable!==true)return hold('main changed or PR not mergeable');
  if(!same(applied,expected)){
   if(e.inFlightMigration===true)return hold('migration in flight; reconcile before retry');
   const next=p.migrations[applied.length];
   return out('REQUEST_STAGING_MIGRATION','exact approved next migration only',{version:next.version,path:next.path,sha256:next.sha256});
  }
  if(e.dbVerification?.head!==p.head||e.dbVerification.ref!==p.supabaseRef||e.dbVerification.result!=='PASS')return out('VERIFY_DATABASE','verify schema, history, RLS/grants, auth and compatibility');
  return out('REQUEST_MERGE','database gate passed; merge approved candidate only',{head:p.head,base:p.base,tree:p.tree});
 }
 if(pr.merged!==true||!sha(pr.mergeSha)||main.sha!==pr.mergeSha||main.tree!==p.tree||!same(applied,expected))return hold('merged main or cloud history does not match release plan');
 if(e.dbVerification?.head!==p.head||e.dbVerification.ref!==p.supabaseRef||e.dbVerification.result!=='PASS')return hold('database verification missing after merge');
 if(e.mainCI?.head!==main.sha||e.mainCI.result!=='PASS'||e.mainCI.requiredJobs!==4)return out('WAIT_MAIN_CI','require exact merged main CI');
 const v=e.vercel;
 if(!v||v.project!==p.vercelProject||v.team!==p.vercelTeam)return hold('wrong Vercel project or team');
 if(!v.deployment)return out('WAIT_VERCEL','wait for automatic main build; never trigger preview');
 const d=v.deployment;
 if(d.sha!==main.sha||d.branch!=='main'||d.target!=='production'||typeof d.id!=='string'||!/^dpl_[A-Za-z0-9]+$/.test(d.id))return hold('Vercel deployment not bound to exact main');
 if(['QUEUED','BUILDING','INITIALIZING'].includes(d.status))return out('WAIT_VERCEL','main build pending');
 if(['ERROR','CANCELED','BLOCKED'].includes(d.status))return hold('Vercel failed; diagnose logs and prepare reviewed fix, no blind retry');
 if(d.status!=='READY')return hold('unknown deployment state');
 if(e.smoke?.deploymentId!==d.id||e.smoke.sha!==main.sha||e.smoke.result!=='PASS')return out('REQUEST_SMOKE','verify exact deployment health and synthetic runtime',{deploymentId:d.id,sha:main.sha});
 if(e.runtimeErrorScan?.deploymentId!==d.id||e.runtimeErrorScan.result!=='PASS')return out('VERIFY_RUNTIME','verify runtime errors and monitoring');
 return out('PASS_STAGING','exact CI, migration, main build, smoke and runtime evidence passed',{sha:main.sha,deploymentId:d.id});
}
