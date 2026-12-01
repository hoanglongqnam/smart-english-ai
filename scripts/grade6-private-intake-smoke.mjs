// Synthetic local-only transaction acceptance; never connect to hosted DB.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import postgres from 'postgres';
import {stagingSql} from '../automation/grade6-stage-sql.mjs';
const cli=fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js',import.meta.url));
const status=JSON.parse(execFileSync(process.execPath,[cli,'status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const url=new URL(status.DB_URL??status.db_url);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'isolated DB required');
const db=postgres(url.toString(),{ssl:false,prepare:false,max:1});
const row={id:'gs6-lab-001',type:'multiple-choice',title:'Synthetic lesson',question:'<p>Choose the number.</p>',options:['one','two','three','four'],correct_answer:'two',explanation:'Giải thích đủ dài chỉ dùng kiểm thử cục bộ.',explanation_html:'<p>Giải thích đủ dài chỉ dùng kiểm thử cục bộ.</p>'};
async function apply(rows){try{await db.unsafe(stagingSql(rows)).simple()}catch(e){await db.unsafe('rollback').simple();throw e}}
try{
 const before=await db`select count(*)::int as n from private.grade6_intake_drafts`;
 assert.equal(before[0].n,0);
 await apply([row]);await apply([row]);
 const result=await db`select source_id,correct_option,prompt from private.grade6_intake_drafts`;
 assert.deepEqual(result.map(x=>({...x})),[{source_id:row.id,correct_option:2,prompt:'Choose the number.'}]);
 // A changed existing row with a new companion row must roll back the whole batch.
 const newRow={...row,id:'gs6-lab-002',question:'Select a number.'};
 await assert.rejects(apply([newRow,{...row,correct_answer:'three'}]),/intake conflict/);
 assert.equal((await db`select count(*)::int as n from private.grade6_intake_drafts`)[0].n,1);
 // Another ID cannot reinsert the same normalized content.
 await assert.rejects(apply([{...row,id:'gs6-lab-003'}]),e=>e.code==='23505');
 await assert.rejects(db`update private.grade6_intake_drafts set correct_option=3 where source_id=${row.id}`,e=>e.code==='55000');
 assert.equal((await db`select count(*)::int as n from public.content_publications`)[0].n,0);
 console.log('Grade 6 private staging: import, retry, conflict rollback, deduplication, immutability and no publication PASS');
}finally{await db.end()}
