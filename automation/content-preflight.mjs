// Private local draft intake. Never writes to database, publishes, or emits answer keys.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {validateObjective} from '../src/modules/curriculum/contract.mjs';
import {parseExercise} from '../src/modules/exercises/renderer-contract.mjs';
import {scoreExercise} from '../src/modules/exercises/scoring-core.mjs';
const norm=s=>s.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ');
const text=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
const digest=s=>createHash('sha256').update(s).digest('hex');
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const exact=(o,fields)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
const keyCode=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{1,79}$/.test(s);
export function draftFingerprint(exercise,passage=''){
 const e=parseExercise(exercise);
 if(!['single-choice','short-answer'].includes(e.type))throw new TypeError('unsupported draft type');
 return digest(JSON.stringify([e.type,norm(passage),norm(e.prompt),e.options.map(x=>norm(x.label)).sort()]));
}
export function preflightDraftPack(pack,existing=[]){
 if(!exact(pack,['schemaVersion','items'])||pack.schemaVersion!==1||!Array.isArray(pack.items)||pack.items.length<1||pack.items.length>1000||!Array.isArray(existing)||existing.length>100000||existing.some(x=>!hex(x)))throw new TypeError('invalid pack or fingerprint index');
 const seen=new Set(existing),identities=new Set(),rows=[];
 const coverage={grades:{},cefr:{},skills:{},interactions:{},concepts:new Set(),objectives:new Set()};
 for(const [index,item] of pack.items.entries()){
  const errors=[];let fingerprint=null,objective=null,e=null;
  try{
   if(!exact(item,['objective','conceptCodes','exercise','answerKey','exampleCorrectResponse','explanationVi','passage','source','status']))throw new TypeError('invalid envelope');
   if(item.status!=='draft')errors.push('DRAFT_ONLY');
   if(!exact(item.source,['kind','reference'])||!['original','authorized'].includes(item.source.kind)||!text(item.source.reference,500))errors.push('SOURCE_REVIEW_REQUIRED');
   if(!text(item.explanationVi,1000))errors.push('EXPLANATION_REQUIRED');
   if(typeof item.passage!=='string'||item.passage.length>3000)errors.push('INVALID_PASSAGE');
   objective=validateObjective(item.objective);
   if(!Array.isArray(item.conceptCodes)||item.conceptCodes.length<1||item.conceptCodes.length>8||item.conceptCodes.some(x=>!keyCode(x))||new Set(item.conceptCodes).size!==item.conceptCodes.length)errors.push('INVALID_CONCEPTS');
   e=parseExercise(item.exercise);
   if(!['single-choice','short-answer'].includes(e.type))errors.push('UNSUPPORTED_TYPE');
   else{
    const fields=e.type==='single-choice'?['exerciseId','version','type','correctOptionId']:['exerciseId','version','type','acceptedAnswers'];
    if(!exact(item.answerKey,fields)||!scoreExercise(e,item.answerKey,item.exampleCorrectResponse).correct)errors.push('INVALID_KEY_OR_EXAMPLE');
    if(e.type==='single-choice'&&new Set(e.options.map(x=>norm(x.label))).size!==e.options.length)errors.push('DUPLICATE_OPTIONS');
    if(typeof item.passage==='string'){
     fingerprint=draftFingerprint(e,item.passage);
     if(seen.has(fingerprint))errors.push('DUPLICATE_CONTENT');
    }
    const identity=e.id+':'+e.version;
    if(identities.has(identity))errors.push('DUPLICATE_IDENTITY');
    identities.add(identity);
   }
  }catch{errors.push('INVALID_CONTRACT');}
  if(fingerprint)seen.add(fingerprint);
  if(errors.length===0){
   for(const [key,value] of [['grades',objective.grade],['cefr',objective.cefr],['skills',objective.skill],['interactions',e.type]])coverage[key][value]=(coverage[key][value]??0)+1;
   item.conceptCodes.forEach(x=>coverage.concepts.add(x));coverage.objectives.add(objective.code);
  }
  rows.push({index:index+1,status:errors.length?'HOLD':'READY_FOR_HUMAN_REVIEW',errors:[...new Set(errors)],fingerprint});
 }
 const ready=rows.filter(x=>x.status==='READY_FOR_HUMAN_REVIEW').length;
 return {total:rows.length,ready,held:rows.length-ready,coverage:{...coverage,concepts:coverage.concepts.size,objectives:coverage.objectives.size},rows,publicationAuthorized:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length<3||process.argv.length>4)throw Error('usage: node automation/content-preflight.mjs <private-draft.json> [fingerprints.json]');
  const parse=async path=>{const s=await readFile(path,'utf8');if(s.length>16_000_000)throw Error('input too large');return JSON.parse(s)};
  const result=preflightDraftPack(await parse(process.argv[2]),process.argv[3]?await parse(process.argv[3]):[]);
  console.log(JSON.stringify(result,null,2));process.exitCode=result.held?2:0;
 }catch{console.error('HOLD: invalid or unreadable private input');process.exitCode=2;}
}
