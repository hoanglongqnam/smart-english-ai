import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('single cloud CI without privileged fork execution',()=>{assert.deepEqual(readdirSync(new URL('../.github/workflows/',import.meta.url)),['ci.yml']);const ci=read('.github/workflows/ci.yml');assert.match(ci,/contents: read/);assert.doesNotMatch(ci,/pull_request_target|self-hosted|secrets\./);assert.match(ci,/persist-credentials: false/);assert.match(ci,/always\(\)/)});
test('master plan excludes old content',()=>assert.match(read('docs/MASTER_PLAN.md'),/EXCLUDE old question bank/));
test('private schema boundary and grants',()=>{const s=read('supabase/drafts/foundation.sql');assert.match(s,/enable row level security/gi);assert.match(s,/revoke all on schema private/gi);assert.match(s,/grant select on public.profiles to authenticated/gi)});
