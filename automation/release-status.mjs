// Read-only status adapter for three providers. It cannot deploy, merge or migrate.
import {TARGET,migrationVersions,BASELINE} from './release-policy.mjs';
import {pathToFileURL} from 'node:url';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const validOrigins=new Set(['https://api.github.com','https://api.supabase.com','https://api.vercel.com']);
async function get(url,token){
 if(!token||!validOrigins.has(new URL(url).origin))throw new Error('missing provider token or invalid origin');
 const response=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!response.ok)throw new Error('provider HTTP '+response.status);
 return response.json();
}
export async function readStatus(tokens,request=get){
 const gh='https://api.github.com/repos/'+TARGET.repository;
 const sb='https://api.supabase.com/v1/projects/'+TARGET.supabaseRef;
 const vc='https://api.vercel.com/v6/deployments?'+new URLSearchParams({projectId:TARGET.vercelProject,teamId:TARGET.vercelTeam,limit:'20',target:'production'});
 const [main,pr,project,rows,deployments]=await Promise.all([
  request(gh+'/git/ref/heads/main',tokens.github),request(gh+'/pulls/6',tokens.github),
  request(sb,tokens.supabase),request(sb+'/database/migrations',tokens.supabase),request(vc,tokens.vercel)
 ]);
 if(!sha(main?.object?.sha)||!sha(pr?.head?.sha)||pr.number!==6||pr.head.repo?.full_name!==TARGET.repository||pr.base?.ref!=='main'||project?.id!==TARGET.supabaseRef||!Array.isArray(deployments?.deployments))throw new Error('provider identity or response mismatch');
 const applied=migrationVersions(rows);
 const current=deployments.deployments.filter(d=>d.projectId===TARGET.vercelProject&&d.target==='production'&&d.meta?.githubCommitRef==='main'&&d.meta?.githubCommitSha===main.object.sha&&d.meta?.githubOrg==='hoanglongqnam'&&d.meta?.githubRepo==='smart-english-ai').sort((a,b)=>b.created-a.created)[0];
 return {repository:TARGET.repository,main:main.object.sha,prHead:pr.head.sha,supabase:{ref:TARGET.supabaseRef,status:project.status,migrationVersions:applied,baselinePrefix:BASELINE.every((v,i)=>applied[i]===v)},vercel:{project:TARGET.vercelProject,team:TARGET.vercelTeam,deployment:current?{id:current.uid??current.id,status:current.readyState??current.state,sha:current.meta.githubCommitSha,branch:'main',target:'production'}:null},note:'Read-only status; no release acceptance or mutation implied.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)readStatus({github:process.env.GH_TOKEN,supabase:process.env.SUPABASE_READ_TOKEN,vercel:process.env.VERCEL_READ_TOKEN}).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{console.error('HOLD:',e.message);process.exitCode=1;});
