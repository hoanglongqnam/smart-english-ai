import test from 'node:test';
import assert from 'node:assert/strict';
import {missionWorldEnabled} from '../src/modules/world/mission-world-policy.mjs';
test('mission world preview is off by default and requires both explicit lab flags',()=>{
 for(const env of [{},{ENABLE_WORLD_LAB:'1'},{ENABLE_MISSION_WORLD_LAB:'1'},{ENABLE_WORLD_LAB:'true',ENABLE_MISSION_WORLD_LAB:'1'}])assert.equal(missionWorldEnabled(env),false);
 assert.equal(missionWorldEnabled({ENABLE_WORLD_LAB:'1',ENABLE_MISSION_WORLD_LAB:'1'}),true);
});
test('mission world preview is never enabled on Vercel',()=>{
 for(const value of ['1','0','true','production'])assert.equal(missionWorldEnabled({ENABLE_WORLD_LAB:'1',ENABLE_MISSION_WORLD_LAB:'1',VERCEL:value}),false);
});
