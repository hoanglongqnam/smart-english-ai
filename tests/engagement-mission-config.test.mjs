import test from 'node:test';
import assert from 'node:assert/strict';
import {engagementMissionLabConfigs} from '../src/modules/shared-learning/local-app-mode.mjs';
const ids=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-00000000000'+(i+1));
const env={ENABLE_ENGAGEMENT_LAB:'1',ENABLE_COMPANION_LAB:'1',COMPANION_LAB_LEARNER:ids[0],ENABLE_LEARNING:'1',LEARNING_DB_LOCAL_TEST:'1',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',LEARNING_DB_URL:'postgres://smart_english_learning_login:fixture@127.0.0.1:54322/postgres',ENGAGEMENT_ARENA_MISSION:ids[1],ENGAGEMENT_ARENA_OBJECTIVE:ids[2],ENGAGEMENT_GAME_MISSION:ids[3],ENGAGEMENT_GAME_OBJECTIVE:ids[4]};
test('engagement missions bind exactly one isolated learner and two distinct objectives',()=>{
 const result=engagementMissionLabConfigs(env);assert.equal(result.length,2);assert.equal(result[0].learnerId,ids[0]);
 for(const change of [{VERCEL:'1'},{ENABLE_ENGAGEMENT_LAB:'0'},{ENGAGEMENT_GAME_MISSION:ids[1]},{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'},{ENGAGEMENT_ARENA_OBJECTIVE:'bad'}])assert.deepEqual(engagementMissionLabConfigs({...env,...change}),[]);
});
