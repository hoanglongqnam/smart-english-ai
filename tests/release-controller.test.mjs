import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGET,BASELINE,decideRelease,validatePlan,migrationVersions} from '../automation/release-policy.mjs';
import {readStatus} from '../automation/release-status.mjs';
const head='a'.repeat(40),base='b'.repeat(40),tree='c'.repeat(40),merged='d'.repeat(40),now=1800000000000;
const versions=[...BASELINE,'20261130113923'];
const p={...TARGET,environment:'staging',head,base,tree,ciRunId:42,ciAttempt:1,migrations:versions.map(version=>({version,path:'supabase/migrations/'+version+'_test.sql',sha256:'e'.repeat(64)}))};
const approval={...p,decision:'GO_STAGING',migrationDigests:p.migrations.map(m=>m.version+':'+m.sha256),reviewId:'operator-review-1',expiresAt:now+60000};
const pr={number:6,repository:TARGET.repository,head,base,tree,merged:false,mergeable:true};
const dbVerification={head,ref:TARGET.supabaseRef,result:'PASS'};
const evidence={approval,humanGates:'PASS',oldAppCompatible:true,backupVerified:true,rollbackReviewed:true,appliedBytesVerified:true,ci:{head,runId:42,attempt:1,result:'PASS_LAB',requiredJobs:4},pr,main:{sha:base,tree:'f'.repeat(40)},supabase:{ref:TARGET.supabaseRef,status:'ACTIVE_HEALTHY',migrations:BASELINE.map(version=>({version}))}};
const d=(patch={},plan=p)=>decideRelease(plan,{...evidence,...patch},now);
const full={...evidence.supabase,migrations:versions.map(version=>({version}))};
const after={supabase:full,dbVerification,pr:{...pr,merged:true,mergeSha:merged},main:{sha:merged,tree},mainCI:{head:merged,result:'PASS',requiredJobs:4},vercel:{project:TARGET.vercelProject,team:TARGET.vercelTeam,deployment:{id:'dpl_abc',sha:merged,branch:'main',target:'production',status:'READY'}}};
test('staging approval exact SHA and expiry required; production is outside scope',()=>{
 for(const a of [null,{...approval,head:base},{...approval,expiresAt:now},{...approval,migrationDigests:[]},{...approval,decision:'GO_PRODUCTION'}])assert.equal(d({approval:a}).action,'HOLD');
 assert.throws(()=>validatePlan({...p,environment:'production'}));
 assert.throws(()=>validatePlan({...p,supabaseRef:'old-project'}));
});
test('human, compatibility and immutable history evidence required',()=>{
 for(const key of ['oldAppCompatible','backupVerified','rollbackReviewed','appliedBytesVerified'])assert.equal(d({[key]:false}).action,'HOLD');
 assert.equal(d({humanGates:'PENDING'}).action,'HOLD');
 assert.equal(d({ci:{...evidence.ci,requiredJobs:3}}).action,'HOLD');
});
test('migration must be exact next unapplied version; drift and in-flight retry block',()=>{
 const next=d();assert.equal(next.action,'REQUEST_STAGING_MIGRATION');assert.equal(next.version,versions.at(-1));
 assert.equal(d({inFlightMigration:true}).action,'HOLD');
 assert.equal(d({supabase:{...full,migrations:[...full.migrations,{version:'20261201000000'}]}}).action,'HOLD');
 assert.equal(d({supabase:{...full,migrations:full.migrations.slice(1)}}).action,'HOLD');
 assert.throws(()=>migrationVersions([{version:BASELINE[0]},{version:BASELINE[0]}]));
});
test('only verify then merge exact base and head',()=>{
 assert.equal(d({supabase:full}).action,'VERIFY_DATABASE');
 assert.equal(d({supabase:full,dbVerification}).action,'REQUEST_MERGE');
 assert.equal(d({supabase:full,dbVerification,main:{sha:merged,tree}}).action,'HOLD');
 assert.equal(d({pr:{...pr,head:base}}).action,'HOLD');
});
test('main CI and Vercel exact SHA, project, branch and target required',()=>{
 assert.equal(d({...after,mainCI:null}).action,'WAIT_MAIN_CI');
 assert.equal(d({...after,main:{sha:merged,tree:base}}).action,'HOLD');
 assert.equal(d({...after,vercel:{...after.vercel,deployment:null}}).action,'WAIT_VERCEL');
 for(const patch of [{sha:base},{branch:'preview'},{target:null},{status:'ERROR'},{status:'CANCELED'}])assert.equal(d({...after,vercel:{...after.vercel,deployment:{...after.vercel.deployment,...patch}}}).action,'HOLD');
 assert.equal(d({...after,vercel:{...after.vercel,project:'wrong'}}).action,'HOLD');
 assert.equal(d({...after,vercel:{...after.vercel,deployment:{...after.vercel.deployment,status:'BUILDING'}}}).action,'WAIT_VERCEL');
});
test('READY is not acceptance; smoke and runtime scan bind exact deployment',()=>{
 assert.equal(d(after).action,'REQUEST_SMOKE');
 const smoke={deploymentId:'dpl_abc',sha:merged,result:'PASS'};
 assert.equal(d({...after,smoke:{...smoke,sha:base}}).action,'REQUEST_SMOKE');
 assert.equal(d({...after,smoke}).action,'VERIFY_RUNTIME');
 assert.equal(d({...after,smoke,runtimeErrorScan:{deploymentId:'dpl_abc',result:'PASS'}}).action,'PASS_STAGING');
});
test('live read adapter selects only exact main deployment and reads fixed staging project',async()=>{
 const request=async url=>{
  if(url.includes('/git/ref/'))return {object:{sha:base}};
  if(url.includes('/pulls/'))return {number:6,head:{sha:head,repo:{full_name:TARGET.repository}},base:{ref:'main'}};
  if(url.endsWith('/database/migrations'))return BASELINE.map(version=>({version}));
  if(url.includes('api.supabase.com'))return {id:TARGET.supabaseRef,status:'ACTIVE_HEALTHY'};
  const dep={uid:'dpl_xyz',projectId:TARGET.vercelProject,target:'production',created:1,readyState:'READY',meta:{githubCommitRef:'main',githubCommitSha:base,githubOrg:'hoanglongqnam',githubRepo:'smart-english-ai'}};
  return {deployments:[{...dep,created:2,meta:{...dep.meta,githubCommitSha:head}},dep]};
 };
 const r=await readStatus({},request);
 assert.equal(r.main,base);assert.equal(r.vercel.deployment.id,'dpl_xyz');assert.equal(r.supabase.baselinePrefix,true);
});
