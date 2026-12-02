// Presentation only: receives the already-authorized mission list from the server.
const normalized=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/đ/g,'d').trim().replace(/\s+/gu,' ');
export function filterMissionCatalog(items,query,filter){
 if(!Array.isArray(items))throw new TypeError('invalid mission catalog');
 const q=typeof query==='string'?query.slice(0,80).trim():'';
 const selected=['new','active','completed'].includes(filter)?filter:'all';
 const state=m=>m.completed?'completed':m.sessionId?'active':'new';
 const counts={all:items.length,new:0,active:0,completed:0};
 for(const item of items)counts[state(item)]++;
 const visible=items.filter(m=>(selected==='all'||state(m)===selected)&&normalized(m.title).includes(normalized(q)));
 return {query:q,filter:selected,counts,visible};
}
