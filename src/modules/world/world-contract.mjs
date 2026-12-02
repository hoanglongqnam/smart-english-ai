// Renderer-neutral synthetic world contract. No learning/scoring authority.
export const INITIAL_SCENE_MAX_BYTES=3_000_000;
const MAX_LOCATIONS=32,MAX_ASSETS=24;
const identifier=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{1,47}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=80;
const coord=x=>Number.isFinite(x)&&Math.abs(x)<=100;
const fail=()=>{throw new TypeError('invalid world manifest or navigation');};
export function validateWorld(input){
 if(!exact(input,['version','id','title','startId','locations','assets'])||input.version!==1||!identifier(input.id)||!text(input.title)||!identifier(input.startId)||!Array.isArray(input.locations)||input.locations.length<1||input.locations.length>MAX_LOCATIONS||!Array.isArray(input.assets)||input.assets.length>MAX_ASSETS)fail();
 const ids=new Set(),assetIds=new Set(),assetPaths=new Set(),locations=[],assets=[];
 for(const l of input.locations){
  if(!exact(l,['id','label','x','z','neighbors'])||!identifier(l.id)||ids.has(l.id)||!text(l.label)||!coord(l.x)||!coord(l.z)||!Array.isArray(l.neighbors)||l.neighbors.length>MAX_LOCATIONS||!l.neighbors.every(identifier)||new Set(l.neighbors).size!==l.neighbors.length||l.neighbors.includes(l.id))fail();
  ids.add(l.id);locations.push({...l,neighbors:[...l.neighbors]});
 }
 const byId=new Map(locations.map(l=>[l.id,l]));
 if(!ids.has(input.startId))fail();
 for(const l of locations)for(const n of l.neighbors)if(!byId.get(n)?.neighbors.includes(l.id))fail();
 const visited=new Set([input.startId]),pending=[input.startId];
 while(pending.length){for(const n of byId.get(pending.pop()).neighbors)if(!visited.has(n)){visited.add(n);pending.push(n);}}
 if(visited.size!==locations.length)fail();
 let bytes=0;
 for(const a of input.assets){
  if(!exact(a,['id','path','bytes','license','source'])||!identifier(a.id)||assetIds.has(a.id)||typeof a.path!=='string'||!/^\/world-assets\/[a-z0-9-]+\.glb$/.test(a.path)||assetPaths.has(a.path)||!Number.isSafeInteger(a.bytes)||a.bytes<=0||a.bytes>INITIAL_SCENE_MAX_BYTES||!['original','CC0-1.0','CC-BY-4.0'].includes(a.license)||!text(a.source))fail();
  assetIds.add(a.id);assetPaths.add(a.path);bytes+=a.bytes;if(bytes>INITIAL_SCENE_MAX_BYTES)fail();assets.push({...a});
 }
 return {version:1,id:input.id,title:input.title,startId:input.startId,locations,assets};
}
export function chooseWorldMode({preferred='2d',webglAvailable=false,reducedMotion=false,contextLost=false}={}){
 if(!['2d','3d'].includes(preferred)||![webglAvailable,reducedMotion,contextLost].every(x=>typeof x==='boolean'))fail();
 return preferred==='3d'&&webglAvailable&&!reducedMotion&&!contextLost?'3d':'2d';
}
export function moveWorld(world,currentId,destinationId){
 const valid=validateWorld(world),current=valid.locations.find(l=>l.id===currentId);
 if(!current||!current.neighbors.includes(destinationId))fail();
 return destinationId;
}
export const HOI_AN_LAB=Object.freeze({
 version:1,id:'hoi-an-lab',title:'Explore Hoi An — synthetic lab',startId:'town-square',
 locations:Object.freeze([
  Object.freeze({id:'town-square',label:'Town square / Quảng trường',x:0,z:0,neighbors:Object.freeze(['lantern-street','riverside'])}),
  Object.freeze({id:'lantern-street',label:'Lantern street / Phố đèn lồng',x:4,z:0,neighbors:Object.freeze(['town-square','riverside'])}),
  Object.freeze({id:'riverside',label:'Riverside / Bờ sông',x:0,z:5,neighbors:Object.freeze(['town-square','lantern-street'])})
 ]),assets:Object.freeze([])
});
