import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('new vocabulary candidate covers six provisional levels, 12 original words per level',()=>{
 const bank=JSON.parse(read('content-candidates/garden-vocabulary-v1.json'));
 assert.equal(bank.status,'draft');
 assert.equal(bank.words.length,72);
 const seen=new Set();
 for(const w of bank.words){
  assert.equal(w.review_status,'draft');assert.ok(/[.!?]$/.test(w.example_en)&&w.meaning_vi);
  const key=w.headword+'|'+w.part_of_speech+'|'+w.meaning_vi;assert.ok(!seen.has(key));seen.add(key);
 }
 for(const level of ['Pre-A1','A1','A2','B1','B2','C1'])assert.equal(bank.words.filter(w=>w.cefr_code===level).length,12);
});
test('daily session, server-owned rewards and spaced review are protected',()=>{
 const s=read('supabase/drafts/daily_vocabulary_garden.sql');
 assert.match(s,/unique\(user_id,local_day\)/i);assert.match(s,/auth\.uid\(\)/);assert.match(s,/pg_advisory_xact_lock/);
 assert.match(s,/c\.due_on<=d or \(c\.word_id is null/);assert.match(s,/private\.fsrs_record_review/);assert.match(s,/private\.fsrs_transition/);assert.match(s,/private\.reward_grant/);assert.match(s,/private\.vocabulary_pick/);assert.doesNotMatch(s,/create table private\.garden_(words|cards|progress|checkins)/);
 assert.match(s,/review_status='approved'/);assert.match(s,/Asia\/Ho_Chi_Minh/);
 assert.match(s,/public\.garden_answer[\s\S]*security invoker/);
 assert.match(s,/revoke all on private\.%I from public,anon,authenticated,service_role/);
 assert.doesNotMatch(s,/insert into private\.vocabulary_entries/i);assert.match(s,/primary key\(user_id,source_kind,source_key,reward_kind\)/);
 assert.match(read('src/app/today/page.tsx'),/<Garden initial=\{garden\}/);
});

test('SQL function bodies retain complete dollar delimiters and committed migration matches draft',()=>{
 const s=read('supabase/drafts/daily_vocabulary_garden.sql');
 assert.doesNotMatch(s,/^(?:.* as \$|end \$;|\$;)$/m);
 const functions=[...s.matchAll(/create function [^;]*? as \$\$[\s\S]*?\$\$;/gi)];
 assert.equal(functions.length,15);
 assert.equal(read('supabase/migrations/20261201000021_daily_vocabulary_garden.sql'),s);
});
