import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Batch 01 SQL has one transaction and intact dollar delimiters',()=>{
 const sql=read('supabase/drafts/studio_gateway.sql');
 assert.equal(sql,read('supabase/migrations/20261130113923_studio_gateway.sql'));
 assert.equal((sql.match(/^begin;$/gm)||[]).length,1);
 assert.equal((sql.match(/^commit;$/gm)||[]).length,1);
 assert.ok(sql.trimEnd().endsWith('commit;'));
 assert.doesNotMatch(sql,/(?: as \$|^\$;)$/gm);
 const functions=[...sql.matchAll(/^create function ([\w.]+)\(/gm)].map(m=>m[1]);
 const tables=[...sql.matchAll(/^create table ([\w.]+) \(/gm)].map(m=>m[1]);
 assert.equal(new Set(functions).size,functions.length);
 assert.equal(new Set(tables).size,tables.length);
 assert.equal((sql.match(/ as \$\$$/gm)||[]).length,(sql.match(/^\$\$;$/gm)||[]).length);
 assert.ok(sql.includes("or o->>'id' !~ '^[a-z0-9][a-z0-9-]{1,79}$'"));
});
test('learning pgTAP uses intact dollar quotes and matches its plan',()=>{
 const sql=read('supabase/tests/learning-persistence.test.sql');
 assert.doesNotMatch(sql,/^select (?:throws_ok|lives_ok)\(\$(?!\$)/gm);
 assert.doesNotMatch(sql,/^select (?:throws_ok|lives_ok)\(.*(?<!\$)\$,/gm);
 const plan=Number(sql.match(/^select plan\((\d+)\);$/m)?.[1]);
 assert.equal((sql.match(/^select (?:ok|is|lives_ok|throws_ok)\(/gm)||[]).length,plan);
});

test('editorial gate is wired into all learning entry points and audit tables are protected',()=>{
 const sql=read('supabase/drafts/studio_gateway.sql');
 function body(name){
  const start=sql.indexOf('create function private.'+name+'(');
  assert.ok(start>=0,name);
  const end=sql.indexOf('\n$$;',start);
  assert.ok(end>start,name);
  return sql.slice(start,end);
 }
 for(const [name,needle] of [
  ['learning_validate_mission','private.learning_require_available(new.exercise_ids)'],
  ['learning_start','private.learning_require_available(m.exercise_ids)'],
  ['learning_prepare','private.learning_require_available(m.exercise_ids)'],
  ['learning_state','private.learning_require_available(m.exercise_ids)'],
  ['learning_list','private.learning_exercises_available(m.exercise_ids)'],
  ['learning_commit','prep:=private.learning_prepare(']
 ])assert.ok(body(name).includes(needle),name);
 assert.ok(sql.includes("'exercise_versions','exercise_answer_keys','exercise_reviews','exercise_retirements','mission_versions'"));
 assert.ok(body('learning_require_available').includes('for share'));
 assert.ok(body('learning_exercises_available').includes("r.decision='approve'"));
 assert.ok(body('learning_exercises_available').includes('private.exercise_retirements'));
});
