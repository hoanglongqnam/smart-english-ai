// Real local Auth + separate restricted DB login; no hosted credentials.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import postgres from 'postgres';
const st=JSON.parse(execFileSync('npx',['--no-install','supabase','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const api=st.API_URL??st.api_url,key=st.PUBLISHABLE_KEY??st.ANON_KEY??st.publishable_key??st.anon_key;
const dbUrl=new URL(st.DB_URL??st.db_url);
assert.match(api,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
assert.ok(['127.0.0.1','localhost'].includes(dbUrl.hostname));
const admin=postgres(dbUrl.toString(),{ssl:false,prepare:false,max:1});
let gateway;
const stamp=crypto.randomUUID().replaceAll('-','').slice(0,16);
async function req(path,{method='GET',token,body}={}){
 const res=await fetch(api+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 let data;try{data=await res.json()}catch{data=null}return {status:res.status,data};
}
async function account(name){
 const email='studio-'+stamp+'-'+name+'@example.com',password='Local-only-'+crypto.randomUUID();
 const sign=await req('/auth/v1/signup',{method:'POST',body:{email,password}});assert.ok(sign.status<300);
 const login=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});assert.equal(login.status,200);
 const token=login.data.access_token,claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
 assert.equal(claims.sub,login.data.user.id);assert.ok(claims.session_id);
 return {id:claims.sub,session:claims.session_id,token};
}
try{
 const author=await account('author'),reviewer=await account('reviewer'),learner=await account('learner'),other=await account('other');
 await admin`insert into private.user_roles(user_id,role) values(${author.id},'editor'),(${reviewer.id},'admin'),(${other.id},'editor'),(${learner.id},'student')`;
 const [{id:source}]=await admin`insert into private.content_sources(source_code,title,source_kind,source_version,rights_status,rights_evidence) values(${'source-'+stamp},'Synthetic original','original','1','approved','Local test only') returning id`;
 const [{id:curriculum}]=await admin`insert into private.curricula(code,version,grade,title,source_id) values(${'curriculum-'+stamp},1,6,'Synthetic directions',${source}) returning id`;
 const [{id:unit}]=await admin`insert into private.units(curriculum_id,code,position,title) values(${curriculum},'directions',1,'Directions') returning id`;
 const objectives=await admin`insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values(${unit},'read-route','reading','A1','Identify a destination in a written direction.'),(${unit},'give-route','interaction','A1','Give one simple direction.') returning id,code`;
 const objective=objectives.find(x=>x.code==='read-route').id;
 const [{id:concept}]=await admin`insert into private.concepts(code,title,topo_rank) values(${'direction-'+stamp},'Direction words',0) returning id`;
 await admin`insert into private.objective_concepts(objective_id,concept_id) values(${objective},${concept})`;
 // Test-only login. Fixed identifier and hex password, no interpolation of user input.
 const password=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
 await admin.unsafe("create role smart_english_studio_login login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password '"+password+"'");
 await admin`grant smart_english_studio_gateway to smart_english_studio_login`;
 const restricted=new URL(dbUrl);restricted.username='smart_english_studio_login';restricted.password=password;
 gateway=postgres(restricted.toString(),{ssl:false,prepare:false,max:4});
 async function call(actor,cmd){const [{result}]=await gateway`select private.studio_gateway_call(${actor.id}::uuid,${actor.session}::uuid,${JSON.stringify(cmd)}::text::jsonb) as result`;return result;}
 // Regression: driver must deliver a JSON object, not a JSON-encoded string.
 const probe={action:'list'};
 const [{kind,decoded}]=await gateway`select jsonb_typeof(${JSON.stringify(probe)}::text::jsonb) as kind, ${JSON.stringify(probe)}::text::jsonb as decoded`;
 assert.equal(kind,'object','gateway JSON wire type');
 assert.deepEqual(decoded,probe,'gateway JSON round trip');
 console.log('Studio gateway JSON binding PASS');
 await assert.rejects(gateway`select * from private.content_revisions`,e=>e.code==='42501');
 await assert.rejects(call(learner,{action:'list'}),e=>e.code==='42501');
 await assert.rejects(call({...author,session:reviewer.session},{action:'list'}),e=>e.code==='42501');
 const cmd={action:'submit',itemCode:'route-'+stamp,version:1,sourceId:source,objectiveId:objective,title:'A walk to the park',body:'Go straight. Turn left at the park.'};
 const {revisionId}=await call(author,cmd);
 assert.ok(revisionId);
 assert.equal((await call(other,{action:'list'})).revisions.some(x=>x.id===revisionId),false);
 await assert.rejects(call(other,{...cmd,version:2}),e=>e.code==='42501');
 await assert.rejects(call(author,{action:'review',revisionId,dimension:'pedagogy',decision:'approve',note:'Denied'}),e=>e.code==='42501');
 const queue=await call(reviewer,{action:'list'});assert.ok(queue.revisions.some(x=>x.id===revisionId));
 await call(reviewer,{action:'review',revisionId,dimension:'pedagogy',decision:'approve',note:'Synthetic pedagogy'});
 await assert.rejects(call(reviewer,{action:'publish',revisionId}),e=>e.code==='55000');
 await call(reviewer,{action:'review',revisionId,dimension:'rights',decision:'approve',note:'Synthetic rights'});
 const publishes=await Promise.all(Array.from({length:8},()=>call(reviewer,{action:'publish',revisionId})));
 assert.ok(publishes.every(p=>p.revisionId===revisionId));
 const [{n}]=await admin`select count(*)::int as n from public.content_publications where revision_id=${revisionId}`;assert.equal(n,1);
 const path='/rest/v1/content_publications?select=revision_id,title,body&revision_id=eq.'+revisionId;
 let visible=await req(path,{token:learner.token});assert.equal(visible.status,200);assert.equal(visible.data.length,1);
 await admin`update private.content_sources set rights_status='rejected' where id=${source}`;
 visible=await req(path,{token:learner.token});assert.equal(visible.status,200);assert.equal(visible.data.length,0);
 await assert.rejects(call(reviewer,{action:'publish',revisionId}),e=>e.code==='55000');
 await admin`delete from private.user_roles where user_id=${reviewer.id} and role='admin'`;
 await assert.rejects(call(reviewer,{action:'list'}),e=>e.code==='42501');
 const logout=await req('/auth/v1/logout?scope=local',{method:'POST',token:author.token});assert.ok(logout.status<300);
 await assert.rejects(call(author,{action:'list'}),e=>e.code==='42501');
 console.log('Studio real Auth / restricted login / eight concurrent publishes / withdrawal PASS');
}finally{if(gateway)await gateway.end({timeout:5});await admin.end({timeout:5});}
