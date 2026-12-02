// Local synthetic comparison; this does not convert or mutate learner data.
import assert from 'node:assert/strict';
import postgres from 'postgres';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {fsrsProvider} from '../src/modules/mastery/fsrs-provider.mjs';
const cli=fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js',import.meta.url));
const status=JSON.parse(execFileSync(process.execPath,[cli,'status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const url=new URL(status.DB_URL??status.db_url);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'synthetic local database only');
const sql=postgres(url.toString(),{ssl:false,prepare:false,max:1});
try{
 const now='2026-01-01T00:00:00.000Z';
 const fresh={dueAt:now,lastReviewAt:null,stability:0,difficulty:0,elapsedDays:0,scheduledDays:0,reps:0,lapses:0,learningSteps:0,state:0};
 for(const rating of [1,2,3,4]){
  const [{stability,difficulty,interval_days}]=await sql`select * from private.fsrs_transition(null,null,0,${rating})`;
  const card=fsrsProvider.next(fresh,rating,now);
  assert.ok(Math.abs(stability-card.stability)<1e-7);
  assert.ok(Math.abs(difficulty-card.difficulty)<1e-7);
  const actualHours=(Date.parse(card.dueAt)-Date.parse(now))/3600000;
  if(rating!==4)assert.notEqual(actualHours,interval_days*24,'daily and intraday schedules differ');
  console.log(JSON.stringify({rating,gardenIntervalDays:interval_days,tsFsrsDueHours:actualHours,stability,difficulty}));
 }
 console.log('HOLD: equal initial weights do not imply equivalent scheduling, identity or replay semantics.');
} finally {await sql.end();}
