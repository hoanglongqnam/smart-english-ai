// Server projection adapter only. Caller must use verified actor and trusted
// restricted gateway. Explicit learner view omits internal criterion and review IDs.
import {readingActivity} from './reading-contract.mjs';
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
export function assembleReadingCatalogEntry(snapshot){
 if(!exact(snapshot,['record','mappings','passage','title'])||!text(snapshot.passage,4000)||!text(snapshot.title,200))
  throw new TypeError('invalid reading catalog projection');
 const activity=readingActivity(snapshot.record,snapshot.mappings);
 const learnerView=Object.freeze({exerciseVersionId:activity.exerciseVersionId,publicationId:activity.publicationId,
  title:snapshot.title,passage:snapshot.passage,exercise:activity.exercise,grade:activity.objective.grade,cefr:activity.objective.cefr});
 return Object.freeze({activity,learnerView});
}
