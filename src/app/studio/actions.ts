'use server';
import {redirect} from 'next/navigation';
import {executeStudioCommand,studioEnabled,studioErrorCode} from '@/modules/studio/server';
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
