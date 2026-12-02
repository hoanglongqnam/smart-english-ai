'use server';
import {redirect} from 'next/navigation';
import {executeStudioCommand,studioEnabled,studioErrorCode,grade6QuickPublish} from '@/modules/studio/server';
export async function studioAction(form:FormData){
 if(!studioEnabled())redirect('/today');
 let status='ok';
 try{
  const op=form.get('operation');
  const fields=op==='submit'?['itemCode','version','sourceId','objectiveId','title','body']:
   op==='review'?['revisionId','dimension','decision','note']:
   op==='withdraw'?['revisionId','note']:op==='publish'?['revisionId']:null;
  if(!fields)throw new TypeError('invalid action');
  const allowed=new Set(['operation',...fields]);
  for(const k of form.keys())if(!k.startsWith('$ACTION_')&&!allowed.has(k))throw new TypeError('unexpected field');
  if(form.getAll('operation').length!==1)throw new TypeError('duplicate operation');
  const values:Record<string,unknown>={action:op};
  for(const k of fields){
   const vs=form.getAll(k);
   if(vs.length!==1||typeof vs[0]!=='string')throw new TypeError('invalid form');
   values[k]=k==='version'?Number(vs[0]):vs[0];
  }
  await executeStudioCommand(values);
 }catch(e){status=studioErrorCode(e)}
 if(status==='auth')redirect('/login');
 redirect('/studio?status='+status);
}

export async function grade6QuickPublishAction(form:FormData){
 let status='ok';
 try{
  const note=form.get('note'),evidence=form.get('rightsEvidence')??'';
  if(form.getAll('confirm').length!==1||form.get('confirm')!=='yes'||form.getAll('note').length!==1||form.getAll('rightsEvidence').length>1||typeof note!=='string'||typeof evidence!=='string'||!note.trim()||note.length>500||evidence.length>500)throw new TypeError('invalid quick approval');
  await grade6QuickPublish(note,evidence);
 }catch(e){status=studioErrorCode(e)}
 if(status==='auth')redirect('/login');
 redirect('/studio?status='+status);
}
