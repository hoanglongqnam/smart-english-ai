// Trusted external controller. Never run this from an unreviewed PR checkout.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdir,open,readFile,writeFile,unlink} from 'node:fs/promises';
import {join,isAbsolute} from 'node:path';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {inspectSnapshot,validateState} from './controller.mjs';
import {isDeepStrictEqual} from 'node:util';
export const MAX_BODY=1024*1024;
export function validSignature(body,signature,secret){
 if(typeof secret!=='string'||secret.length<32||!Buffer.isBuffer(body)||typeof signature!=='string'||!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
 const actual=Buffer.from(signature.slice(7),'hex');
 const expected=createHmac('sha256',secret).update(body).digest();
 return timingSafeEqual(actual,expected);
}
export function eventAllowed(event,payload){
 const w=payload?.workflow_run;
 return event==='workflow_run'&&payload?.action==='completed'&&payload.repository?.id===1477610146&&payload.repository?.full_name==='hoanglongqnam/smart-english-ai'&&w?.head_repository?.id===1477610146&&w.workflow_id===435492867&&w.name==='Smart English CI'&&w.event==='pull_request'&&w.head_branch==='feat/learning-slice-batch-01'&&w.status==='completed'&&/^[a-f0-9]{40}$/.test(w.head_sha)&&Number.isSafeInteger(w.id)&&w.id>0&&Number.isSafeInteger(w.run_attempt)&&w.run_attempt>0&&Array.isArray(w.pull_requests)&&w.pull_requests.some(p=>p.number===6);
}
export function makeServer(secret,wake){
 if(typeof secret!=='string'||secret.length<32)throw new Error('webhook secret must be at least 32 characters');
 return createServer(async(req,res)=>{
  const end=(status)=>{res.writeHead(status,{'content-type':'text/plain','cache-control':'no-store'});res.end();};
  if(req.method!=='POST'||req.url!=='/github/ci')return end(404);
  const length=Number(req.headers['content-length']??0);
  if(!Number.isSafeInteger(length)||length<0||length>MAX_BODY)return end(413);
  try{
   let size=0;const chunks=[];
   for await(const c of req){size+=c.length;if(size>MAX_BODY){end(413);req.destroy();return;}chunks.push(c);}
   const raw=Buffer.concat(chunks);
   if(!validSignature(raw,req.headers['x-hub-signature-256'],secret))return end(401);
   const event=req.headers['x-github-event'];
   if(event==='ping')return end(200);
   const payload=JSON.parse(raw.toString('utf8'));
   if(!eventAllowed(event,payload))return end(202);
   // The webhook is only a wake signal, never authorization or execution data.
   wake();return end(202);
  }catch{if(!res.headersSent)end(400);}
 });
}
export function decisionKey(d){
 if(!['FIX','ADVANCE'].includes(d?.action)||!/^[a-f0-9]{40}$/.test(d.head)||!Number.isSafeInteger(d.ciRunId)||d.ciRunId<1||!Number.isSafeInteger(d.attempt)||d.attempt<1)throw new Error('invalid dispatch identity');
 return d.head+'-'+d.ciRunId+'-'+d.attempt;
}
export async function claim(dir,d){
 const file=join(dir,decisionKey(d)+'.json');
 let fd;
 try{fd=await open(file,'wx',0o600);}catch(e){if(e.code==='EEXIST')return false;throw e;}
 try{await fd.writeFile(JSON.stringify({decision:d,status:'claimed',at:new Date().toISOString()})+'\n');await fd.sync();}finally{await fd.close();}
 return true;
}
async function exists(path){try{await readFile(path);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
function runAgent(executable,args,decision,workDir){
 return new Promise((resolve,reject)=>{
  // No shell, no webhook-provided arguments, no webhook secret or GH_TOKEN inherited.
  const keys=['PATH','HOME','USERPROFILE','SYSTEMROOT','TEMP','TMP','APPDATA','LOCALAPPDATA','LANG'];
  const env=Object.fromEntries(keys.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
  const child=spawn(executable,args,{cwd:workDir,env,stdio:['pipe','inherit','inherit'],shell:false,timeout:20*60*1000,windowsHide:true});
  child.once('error',reject);
  child.stdin.on('error',reject);
  child.once('exit',(code,signal)=>code===0?resolve():reject(new Error('agent failed: '+(signal??code))));
  child.stdin.end(JSON.stringify(decision)+'\n');
 });
}
// A successful subprocess or changed branch SHA is not evidence of progress.
export function verifyTransition(before,after){
 const a=validateState(before.state),b=validateState(after.state),d=before.decision;
 if(a.batch!==b.batch||!['FIX','ADVANCE'].includes(d?.action)||d.head!==before.head||!Number.isSafeInteger(d.ciRunId)||d.ciRunId<1||!Number.isSafeInteger(d.attempt)||d.attempt<1||d.step!==a.active.id||!/^[a-f0-9]{40}$/.test(after.head)||after.head===before.head||b.hold!==null)throw new Error('unverified candidate transition');
 if(d.action==='FIX'){
  if(a.active.fixes>=a.maxFixes||!isDeepStrictEqual(b.completed,a.completed)||!isDeepStrictEqual(b.queue,a.queue)||!isDeepStrictEqual(b.active,{...a.active,fixes:a.active.fixes+1}))throw new Error('invalid repair checkpoint');
 }else{
  const next=a.queue[0];
  if(!next||next.manualGate||d.next!==next.id||d.gate!=='PASS_LAB'||!isDeepStrictEqual(b.queue,a.queue.slice(1))||!isDeepStrictEqual(b.active,{id:next.id,status:'candidate',fixes:0})||!isDeepStrictEqual(b.completed,[...a.completed,{id:a.active.id,sha:before.head,ciRunId:d.ciRunId,gate:'PASS_LAB'}]))throw new Error('invalid advancement checkpoint');
 }
 return after.head;
}
async function main(){
 const token=process.env.GH_TOKEN;
 if(process.argv.includes('--once')){
  const snapshot=await inspectSnapshot(token);
  console.log(JSON.stringify({mode:'read-only',head:snapshot.head,decision:snapshot.decision},null,2));
  return;
 }
 const dir=process.env.AUTO_DEV_STATE_DIR;
 const executable=process.env.AUTO_DEV_AGENT_EXECUTABLE;
 const workDir=process.env.AUTO_DEV_AGENT_WORKDIR;
 const enabled=process.env.AUTO_DEV_EXECUTE==='1';
 const args=JSON.parse(process.env.AUTO_DEV_AGENT_ARGS??'[]');
 if(!token||!dir||!isAbsolute(dir)||!Array.isArray(args)||args.some(x=>typeof x!=='string'))throw new Error('read-only GH_TOKEN, absolute AUTO_DEV_STATE_DIR and fixed argument list required');
 if(enabled&&(!executable||!isAbsolute(executable)||!workDir||!isAbsolute(workDir)))throw new Error('execution requires a reviewed absolute agent executable and separate work directory');
 const port=Number(process.env.AUTO_DEV_WEBHOOK_PORT??0);
 if(!Number.isInteger(port)||port<0||port>65535)throw new Error('invalid webhook port');
 await mkdir(dir,{recursive:true,mode:0o700});
 const lock=join(dir,'controller.lock'),hold=join(dir,'HOLD');
 const fd=await open(lock,'wx',0o600);
 await fd.writeFile(String(process.pid));await fd.close();
 let busy=false,pending=false,stopping=false,server,interval,last='';
 async function tick(){
  if(stopping)return;
  if(busy){pending=true;return;}
  busy=true;
  try{
   if(await exists(hold))return;
   const before=await inspectSnapshot(token),d=before.decision;
   const key=JSON.stringify(d);
   if(key!==last){console.log(JSON.stringify(d));last=key;}
   if(!enabled||!['ADVANCE','FIX'].includes(d.action))return;
   // Durable once-per-exact-run claim; a crash requires operator reconciliation.
   if(!await claim(dir,d))return;
   try{
    const fresh=await inspectSnapshot(token);
    if(!isDeepStrictEqual(fresh,before))throw new Error('decision or checkpoint changed before dispatch');
    await runAgent(executable,args,d,workDir);
    const after=await inspectSnapshot(token);
    const verified=verifyTransition(before,after);
    await writeFile(join(dir,decisionKey(d)+'.done'),verified+'\n',{flag:'wx',mode:0o600});
   }catch(e){await writeFile(hold,String(e.message).slice(0,500)+'\n',{flag:'wx',mode:0o600}).catch(()=>{});console.error('HOLD: agent execution requires reconciliation');}
  }catch(e){console.error('Inspection failed; no dispatch:',e.message);}
  finally{busy=false;if(pending&&!stopping){pending=false;queueMicrotask(tick);}}
 }
 function stop(){
  stopping=true;clearInterval(interval);server?.close();
  const poll=setInterval(async()=>{if(!busy){clearInterval(poll);await unlink(lock);process.exitCode=0;}},100);
 }
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
 if(port){
  server=makeServer(process.env.AUTO_DEV_WEBHOOK_SECRET,()=>{void tick();});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 }
 // Polling fallback catches missed webhooks. No AI calls while CI is pending.
 interval=setInterval(()=>{void tick();},30000);
 await tick();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('HOLD:',e.message);process.exitCode=1;});
