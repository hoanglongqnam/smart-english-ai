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
