// Synthetic data only; exact local stack and independent auth sessions.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import postgres from 'postgres';
import {stagingSql} from '../automation/grade6-stage-sql.mjs';
const cli=fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js',import.meta.url));
const st=JSON.parse(execFileSync(process.execPath,[cli,'status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const url=new URL(st.DB_URL??st.db_url),api=st.API_URL??st.api_url,key=st.PUBLISHABLE_KEY??st.ANON_KEY??st.publishable_key??st.anon_key;
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));assert.match(api,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const db=postgres(url.toString(),{ssl:false,prepare:false,max:1});
const seq=(a,b)=>Array.from({length:b-a+1},(_,i)=>String(a+i).padStart(2,'0'));
const suffixes=[...seq(16,30).map(n=>'mcq-0'+n),...seq(1,6).map(n=>'practice-u01-t003-q01-'+n),...seq(7,11).map(n=>'practice-u01-t003-q02-'+n),...seq(12,17).map(n=>'practice-u01-t003-q03-'+n),...seq(18,24).map(n=>'practice-u01-t003-q04-'+n),...seq(1,11).map(n=>'practice-u01-t004-q'+n)];
const rows=suffixes.map((suffix,i)=>({id:'gs6-20261201-v1-'+suffix,type:'multiple-choice',title:i<15?'Synthetic grammar':i<35?'Synthetic vocab 1':i<39?'Synthetic vocab 2':'Synthetic vocab 3',question:'Synthetic question '+i+'?',options:['one','two','three','four'],correct_answer:'two',explanation:'Giải thích tổng hợp dành riêng cho thử nghiệm.',explanation_html:'<p>Giải thích tổng hợp dành riêng cho thử nghiệm.</p>'}));
async function account(name){
 const email='quick-'+name+'-'+crypto.randomUUID()+'@example.com',password='Local-'+crypto.randomUUID();
 async function req(path){const r=await fetch(api+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password})});assert.ok(r.ok);return r.json()}
 await req('/auth/v1/signup');
 const login=await req('/auth/v1/token?grant_type=password'),claims=JSON.parse(Buffer.from(login.access_token.split('.')[1],'base64url'));
 return {id:login.user.id,session:claims.session_id};
}
try{
 const owner=await account('owner'),learner=await account('learner');
 await db`insert into private.user_roles(user_id,role) values(${owner.id},'admin'),(${owner.id},'student'),(${learner.id},'student')`;
 const [{id:source}]=await db`insert into private.content_sources(source_code,title,source_kind,source_version) values('gs6-unit01-intake-v1','Synthetic original','original','gs6-20261201-v1') returning id`;
 const [{id:curr}]=await db`insert into private.curricula(code,version,grade,title,source_id) values('gs6-intake',1,6,'Synthetic curriculum',${source}) returning id`;
 const [{id:unit}]=await db`insert into private.units(curriculum_id,code,position,title) values(${curr},'unit-01',1,'Synthetic unit') returning id`;
 for(const code of ['present-simple','present-continuous','collocations','spend-ing','there-be','people','sports','subjects','school-things'])await db`insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values(${unit},${'gs6-u01-'+code},'reading','A1','Synthetic objective')`;
 await db.unsafe(stagingSql(rows)).simple();
 const publish=(actor,evidence='')=>db`select private.grade6_quick_publish(${actor.id}::uuid,${actor.session}::uuid,'Synthetic owner approval',${evidence}::text) as result`;
 await assert.rejects(publish(owner),e=>e.code==='55000');
 await db`update private.grade6_quick_publish_config set enabled=true where singleton`;
 await assert.rejects(publish(learner,'Synthetic own material'),e=>e.code==='42501');
 await assert.rejects(publish({...owner,session:learner.session},'Synthetic own material'),e=>e.code==='42501');
 await assert.rejects(publish(owner),e=>e.code==='22023');
 const [{result}]=await publish(owner,'Synthetic original content only');
 assert.deepEqual(result,{published:50,missions:4,reused:false});
 const [retry]=await publish(owner);assert.equal(retry.result.reused,true);
 const [counts]=await db`select (select count(*)::int from private.grade6_owner_approvals) approved,(select count(*)::int from private.content_reviews) independent,(select count(*)::int from private.exercise_versions) exercises,(select sum(cardinality(exercise_ids))::int from private.mission_versions) steps`;
 assert.deepEqual(counts,{approved:50,independent:0,exercises:50,steps:50});
 const [{result:missions}]=await db`select private.learning_list(${learner.id}::uuid,${learner.session}::uuid) as result`;assert.equal(missions.length,4);
 const [{result:session}]=await db`select private.learning_start(${learner.id}::uuid,${learner.session}::uuid,${missions[0].id}::uuid) as result`;
 const [{value}]=await db`select private.grade6_last_explanation(${learner.id}::uuid,${learner.session}::uuid,${session}::uuid) as value`;assert.equal(value,null);
 await assert.rejects(db`select private.grade6_last_explanation(${owner.id}::uuid,${owner.session}::uuid,${session}::uuid)`,e=>e.code==='42501');
 const idem=crypto.randomUUID();
 const [{result:prep}]=await db`select private.learning_prepare(${learner.id}::uuid,${learner.session}::uuid,${session}::uuid,0,${idem}::uuid,'option-2') as result`;
 await db`select private.learning_commit(${learner.id}::uuid,${learner.session}::uuid,${session}::uuid,0,${idem}::uuid,'option-2',${prep.exerciseId}::uuid,true,'deterministic-v1')`;
 const [{value:feedback}]=await db`select private.grade6_last_explanation(${learner.id}::uuid,${learner.session}::uuid,${session}::uuid) as value`;assert.equal(feedback,rows[0].explanation);
 await db`update private.content_sources set rights_status='rejected' where id=${source}`;
 await assert.rejects(publish(owner),e=>e.code==='55000');
 const [{result:after}]=await db`select private.learning_list(${learner.id}::uuid,${learner.session}::uuid) as result`;assert.deepEqual(after,[]);
 console.log('Grade 6 owner quick publish: gate, real actor, source attestation, atomic 50/4, retry, learner answer feedback, withdrawal PASS');
}finally{await db.end()}
