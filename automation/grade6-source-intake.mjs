// Offline review bridge for an explicitly authorized GS6 source subset.
// Not a bulk import, DB client, or permission verifier. Never use unreviewed old banks.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {preflightDraftPack} from './content-preflight.mjs';
const types=Object.freeze({'multiple-choice':'single-choice','reading-comprehension':'single-choice','true or false':'single-choice','fill-in-blank':'short-answer',transformation:'short-answer',proofreading:'short-answer'});
const kinds=Object.freeze({'reading-comprehension':'reading-comprehension','true or false':'true-false','fill-in-blank':'fill-in-blank',transformation:'sentence-transformation',proofreading:'proofreading'});
const text=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
// Bind approval to exact content, not merely an old question ID.
export function sourceDigest(row){
 return createHash('sha256').update(JSON.stringify([row.id,row.type,row.question,row.options,row.correct_answer,row.explanation,row.explanation_html??null])).digest('hex');
}
// Only plain text and balanced simple paragraph/emphasis markup; underlining,
// inline slots and other meaningful markup require a human-authored normalized draft.
function plain(s){
 if(!text(s,6000))throw Error('INVALID_TEXT');
 const stack=[];for(const t of s.match(/<[^>]*>/g)??[]){
  if(t==='<br>'||t==='<br/>')continue;
  if(!/^<\/?(?:p|strong|em)>$/.test(t))throw Error('MANUAL_MARKUP_REVIEW');
  if(t.startsWith('</')){if(stack.pop()!==t.slice(2,-1))throw Error('MANUAL_MARKUP_REVIEW')}
  else stack.push(t.slice(1,-1));
 }
 if(stack.length)throw Error('MANUAL_MARKUP_REVIEW');
 const v=s.replace(/<\/?p>|<br\/?\s*>/g,'\n').replace(/<\/?(?:strong|em)>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").trim();
 if(/[<>]|&(?:#\w+|[a-z]+);/i.test(v))throw Error('MANUAL_MARKUP_REVIEW');
 return v;
}
const normalized=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
export function intakeGrade6(rows,reviews){
 if(!Array.isArray(rows)||rows.length>1000||!Array.isArray(reviews)||reviews.length>1000)throw Error('invalid input');
 const approved=new Map();
 for(const r of reviews){
  if(!r||!text(r.id,120)||approved.has(r.id))throw Error('invalid review identity');
  approved.set(r.id,r);
 }
 const seen=new Set(),out=[],items=[];
 for(const [i,row] of rows.entries()){
  const entry={index:i+1,status:'HOLD',reason:'UNREVIEWED_SOURCE'};out.push(entry);
  try{
   if(!row||!text(row.id,120)||seen.has(row.id))throw Error('DUPLICATE_OR_INVALID_ID');
   seen.add(row.id);
   const review=approved.get(row.id);
   if(!review||review.decision!=='GO_DRAFT_REUSE'||!hex(review.sha256)||review.sha256!==sourceDigest(row)||!text(review.rightsReference,500)||!text(review.reviewer,200)||!['original','authorized'].includes(review.sourceKind))continue;
   if(!Object.hasOwn(types,row.type))throw Error('MANUAL_TYPE_REVIEW');
   if(review.objective?.grade!==6)throw Error('GRADE6_ONLY');
   const prompt=plain(row.question),explanation=plain(row.explanation);
   if(explanation.length<25)throw Error('EXPLANATION_REVIEW');
   if(row.explanation_html&&normalized(plain(row.explanation_html))!==normalized(explanation))throw Error('EXPLANATION_MISMATCH');
   if(!Array.isArray(row.options)||!text(row.correct_answer,500))throw Error('INVALID_ANSWER');
   const type=types[row.type],id='gs6-'+sourceDigest(row).slice(0,32),taskKind=kinds[row.type];
   const passage=review.passage??'';
   // A reviewed passage and standalone prompt must be supplied separately, not inferred.
   if(row.type==='reading-comprehension'&&(!text(passage,3000)||!text(review.standalonePrompt,1000)))throw Error('MANUAL_READING_SPLIT');
   const exercise={id,version:1,type,prompt:row.type==='reading-comprehension'?review.standalonePrompt:prompt,options:[],...(taskKind?{taskKind}:{})};
   const answerKey={exerciseId:id,version:1,type};let response;
   if(type==='single-choice'){
    const options=row.options.map(plain),answer=normalized(plain(row.correct_answer));
    if(row.type==='true or false'){
     if(options.length!==2||!options.some(o=>normalized(o)==='true')||!options.some(o=>normalized(o)==='false')||!['true','false'].includes(answer))throw Error('INVALID_TRUE_FALSE');
     exercise.options=[{id:'true',label:'True'},{id:'false',label:'False'}];response=answer;
    }else{
     exercise.options=options.map((label,j)=>({id:'option-'+(j+1),label}));
     const matches=exercise.options.filter(o=>normalized(o.label)===answer);
     if(matches.length!==1)throw Error('AMBIGUOUS_CHOICE');
     response=matches[0].id;
    }
    answerKey.correctOptionId=response;
   }else{
    if(row.options.length||/[\[\]§|]/.test(row.correct_answer))throw Error('MANUAL_VARIANT_REVIEW');
    if(row.type==='fill-in-blank'&&(prompt.match(/_{2,}/g)??[]).length!==1)throw Error('MANUAL_SLOT_REVIEW');
    response=plain(row.correct_answer);answerKey.acceptedAnswers=[response];
   }
   const item={objective:review.objective,conceptCodes:review.conceptCodes,exercise,answerKey,exampleCorrectResponse:response,explanationVi:explanation,passage,source:{kind:review.sourceKind,reference:review.rightsReference},status:'draft'};
   const checked=preflightDraftPack({schemaVersion:1,items:[item]});
   if(checked.held)throw Error('CANONICAL_PREFLIGHT_HOLD');
   items.push(item);entry.status='READY_FOR_HUMAN_REVIEW';entry.reason=null;
  }catch(e){entry.reason=['DUPLICATE_OR_INVALID_ID','INVALID_TEXT','MANUAL_MARKUP_REVIEW','MANUAL_TYPE_REVIEW','GRADE6_ONLY','EXPLANATION_REVIEW','EXPLANATION_MISMATCH','INVALID_ANSWER','MANUAL_READING_SPLIT','INVALID_TRUE_FALSE','AMBIGUOUS_CHOICE','MANUAL_VARIANT_REVIEW','MANUAL_SLOT_REVIEW','CANONICAL_PREFLIGHT_HOLD'].includes(e.message)?e.message:'INVALID_SOURCE_CONTRACT'}
 }
 const draft={schemaVersion:1,items};
 const preflight=items.length?preflightDraftPack(draft):null;
 // Fail closed on duplicates across approved rows; no partial publication.
 const report={total:rows.length,eligible:items.length,held:rows.length-items.length,rows:out,preflight,publicationAuthorized:false};
 return {draft:preflight?.held?{schemaVersion:1,items:[]}:draft,report};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==5)throw Error('usage: node automation/grade6-source-intake.mjs <private-rows.json> <private-reviewed-manifest.json> <new-private-draft.json>');
  const parse=async p=>{const s=await readFile(p,'utf8');if(s.length>16_000_000)throw Error('size');return JSON.parse(s)};
  const {draft,report}=intakeGrade6(await parse(process.argv[2]),await parse(process.argv[3]));
  // Explicit destination outside repository required by operator. Never overwrite.
  if(draft.items.length)await writeFile(process.argv[4],JSON.stringify(draft,null,2),{flag:'wx',mode:0o600});
  console.log(JSON.stringify(report,null,2));
  process.exitCode=report.held||report.preflight?.held?2:0;
 }catch{console.error('HOLD: private input, review or output failure');process.exitCode=2;}
}
