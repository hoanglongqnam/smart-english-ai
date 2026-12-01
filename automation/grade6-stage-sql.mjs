// Owner-authorized private staging; this never grants rights or publishes.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {sourceDigest} from './grade6-source-intake.mjs';
import {draftFingerprint} from './content-preflight.mjs';
const norm=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
const fields=['id','type','question','options','correct_answer','explanation','explanation_html','title'];
const bounded=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
function plain(s,max){
 if(!bounded(s,6000))throw new TypeError('invalid text');
 const stack=[];for(const tag of s.match(/<[^>]*>/g)??[]){
  if(tag==='<br>'||tag==='<br/>')continue;
  if(!/^<\/?(?:p|strong|em)>$/.test(tag))throw new TypeError('markup review');
  if(tag.startsWith('</')){if(stack.pop()!==tag.slice(2,-1))throw new TypeError('markup review');}
  else stack.push(tag.slice(1,-1));
 }
 if(stack.length)throw new TypeError('markup review');
 const value=s.replace(/<\/?p>|<br\/?\s*>/g,'\n').replace(/<\/?(?:strong|em)>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").trim();
 if(!bounded(value,max)||/[<>]|&(?:#\w+|[a-z]+);/i.test(value))throw new TypeError('markup review');
 return value;
}
export function prepareGrade6Staging(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>1000)throw new TypeError('invalid batch');
 const ids=new Set(),fingerprints=new Set();
 return rows.map(row=>{
  if(!row||Object.keys(row).length!==fields.length||fields.some(k=>!Object.hasOwn(row,k))||!/^gs6-[a-z0-9-]{1,115}$/.test(row.id)||ids.has(row.id)||row.type!=='multiple-choice'||!bounded(row.title,200)||!Array.isArray(row.options)||row.options.length!==4)throw new TypeError('invalid source');
  const prompt=plain(row.question,1000),options=row.options.map(o=>plain(o,300)),explanation=plain(row.explanation,1000);
  if(explanation.length<25||(row.explanation_html&&norm(plain(row.explanation_html,1000))!==norm(explanation)))throw new TypeError('explanation review');
  const match=options.map(o=>norm(o)===norm(plain(row.correct_answer,500)));
  if(match.filter(Boolean).length!==1||new Set(options.map(norm)).size!==4)throw new TypeError('answer or option review');
  const digest=sourceDigest(row);
  const exercise={id:'gs6-'+digest.slice(0,32),version:1,type:'single-choice',prompt,options:options.map((label,i)=>({id:'option-'+(i+1),label}))};
  const fingerprint=draftFingerprint(exercise);
  if(fingerprints.has(fingerprint))throw new TypeError('duplicate content');
  ids.add(row.id);fingerprints.add(fingerprint);
  return {source_id:row.id,source_digest:digest,content_fingerprint:fingerprint,source_title:row.title,source_record:row,prompt,options,correct_option:match.indexOf(true)+1,explanation_vi:explanation};
 });
}
export function stagingSql(rows){
 const prepared=prepareGrade6Staging(rows),data=JSON.stringify(prepared).replaceAll("'","''");
 // Exact target must be checked by the operator; no credentials or learner data.
 // Serialize the batch, fail closed on changed source or fingerprint, and never overwrite.
 return "begin;\nset local standard_conforming_strings=on;\nselect pg_advisory_xact_lock(hashtextextended('grade6-intake-v1',0));\ncreate temp table gs6_stage on commit drop as select * from jsonb_to_recordset('"+data+"'::jsonb) as x(source_id text,source_digest text,content_fingerprint text,source_title text,source_record jsonb,prompt text,options text[],correct_option smallint,explanation_vi text);\ninsert into private.grade6_intake_drafts(source_id,source_digest,content_fingerprint,source_title,source_record,prompt,options,correct_option,explanation_vi) select source_id,source_digest,content_fingerprint,source_title,source_record,prompt,options,correct_option,explanation_vi from gs6_stage on conflict(source_id) do nothing;\ndo $verify$ begin if exists(select 1 from gs6_stage s left join private.grade6_intake_drafts d using(source_id) where d.source_id is null or d.source_digest is distinct from s.source_digest or d.content_fingerprint is distinct from s.content_fingerprint or d.source_record is distinct from s.source_record or d.prompt is distinct from s.prompt or d.options is distinct from s.options or d.correct_option is distinct from s.correct_option or d.explanation_vi is distinct from s.explanation_vi or d.source_title is distinct from s.source_title) then raise exception 'intake conflict'; end if; end $verify$;\nselect count(*) as staged from gs6_stage;\ncommit;\n";
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==4)throw new Error('usage');
  const input=await readFile(process.argv[2],'utf8');
  if(input.length>16_000_000)throw new Error('size');
  const rows=JSON.parse(input),query=stagingSql(rows);
  await writeFile(process.argv[3],query,{mode:0o600,flag:'wx'});
  console.log(JSON.stringify({validated:rows.length,sqlSha256:createHash('sha256').update(query).digest('hex'),publicationAuthorized:false}));
 }catch{console.error('HOLD: source validation or private output failed');process.exitCode=2;}
}
