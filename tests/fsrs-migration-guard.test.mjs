import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replaceAll('\r\n','\n');
test('additive FSRS migration changes only the null lapse guard',()=>{
 const original=read('supabase/migrations/20261130155130_fsrs_recall.sql');
 const start=original.indexOf('create function private.recall_commit(');
 const end=original.indexOf('end $$;',start);
 assert.ok(start>=0&&end>start);
 const oldGuard="or (d->>'lapses')::integer not between (c.data->>'lapses')::integer and (c.data->>'lapses')::integer+1";
 const newGuard="or jsonb_typeof(d->'lapses') is distinct from 'number'\n    or not coalesce((d->>'lapses')::integer between (c.data->>'lapses')::integer and (c.data->>'lapses')::integer+1,false)";
 let expected=original.slice(start,end+7).replace('create function private.recall_commit(','create or replace function private.recall_commit(');
 assert.equal(expected.split(oldGuard).length,2);
 expected=expected.replace(oldGuard,newGuard);
 assert.equal(read('supabase/migrations/20261130162433_fsrs_lapses_guard.sql').trim(),`begin;\n${expected}\ncommit;`);
});
