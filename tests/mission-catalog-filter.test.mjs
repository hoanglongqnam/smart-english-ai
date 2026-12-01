import test from 'node:test';
import assert from 'node:assert/strict';
import {filterMissionCatalog} from '../src/modules/missions/catalog-filter.mjs';
const items=[{title:'Khám phá Hội An',completed:false,sessionId:null},{title:'Ôn tập tiếng Anh',completed:false,sessionId:'session'},{title:'School routines',completed:true,sessionId:'done'}];
test('catalog searches Vietnamese without accents and filters authorized progress only',()=>{
 const r=filterMissionCatalog(items,'hoi an','new');assert.deepEqual(r.visible,[items[0]]);
 assert.deepEqual(r.counts,{all:3,new:1,active:1,completed:1});
 assert.deepEqual(filterMissionCatalog(items,'','active').visible,[items[1]]);
 assert.deepEqual(filterMissionCatalog(items,'','completed').visible,[items[2]]);
 assert.deepEqual(filterMissionCatalog(items,'missing','all').visible,[]);
});
test('invalid query parameters cannot widen beyond supplied catalog',()=>{
 assert.deepEqual(filterMissionCatalog(items,['x'],'unknown').visible,items);
 assert.equal(filterMissionCatalog(items,'x'.repeat(100),'all').query.length,80);
 assert.deepEqual(filterMissionCatalog([],'','all').visible,[]);
});
