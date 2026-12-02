// Internal contract only; no route or credential is provisioned here.
// Gateway must enforce the current session/role inside its database transaction.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slug=/^[a-z0-9][a-z0-9-]{1,79}$/;
const string=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const id=x=>typeof x==='string'&&uuid.test(x);
const fields=Object.freeze({
 submit:['action','itemCode','version','sourceId','objectiveId','title','body'],
 review:['action','revisionId','dimension','decision','note'],
 publish:['action','revisionId'],
 withdraw:['action','revisionId','note'],
});
export function parseStudioCommand(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||!Object.hasOwn(fields,v.action))throw new TypeError('invalid action');
 const expected=fields[v.action];
 if(Object.keys(v).length!==expected.length||expected.some(k=>!Object.hasOwn(v,k)))throw new TypeError('invalid fields');
 switch(v.action){
 case 'submit':
  if(typeof v.itemCode!=='string'||!slug.test(v.itemCode)||!Number.isInteger(v.version)||v.version<1||v.version>2147483647||!id(v.sourceId)||!id(v.objectiveId)||!string(v.title,200)||!string(v.body,4000))throw new TypeError('invalid submission');
  return Object.freeze({action:v.action,itemCode:v.itemCode,version:v.version,sourceId:v.sourceId,objectiveId:v.objectiveId,title:v.title.trim(),body:v.body.trim()});
 case 'review':
  if(!id(v.revisionId)||!['pedagogy','rights'].includes(v.dimension)||!['approve','reject'].includes(v.decision)||!string(v.note,1000))throw new TypeError('invalid review');
  return Object.freeze({action:v.action,revisionId:v.revisionId,dimension:v.dimension,decision:v.decision,note:v.note.trim()});
 case 'withdraw':
  if(!id(v.revisionId)||!string(v.note,1000))throw new TypeError('invalid withdrawal');
  return Object.freeze({action:v.action,revisionId:v.revisionId,note:v.note.trim()});
 case 'publish':
  if(!id(v.revisionId))throw new TypeError('invalid publication');
  return Object.freeze({action:v.action,revisionId:v.revisionId});
 }
 throw new TypeError('unknown action');
}
export function createStudioService({verifySession,executeAuthorized}){
 if(typeof verifySession!=='function'||typeof executeAuthorized!=='function')throw new TypeError('missing adapter');
 return async function run(input){
  const command=parseStudioCommand(input);
  const verified=await verifySession();
  // verifySession must validate a real token/session with the auth provider;
  // executeAuthorized must check the bound session, current role and ownership in DB.
  if(!verified||!id(verified.userId)||!id(verified.sessionId)||verified.isAnonymous!==false)throw new Error('AUTH_REQUIRED');
  return executeAuthorized(Object.freeze({userId:verified.userId,sessionId:verified.sessionId}),command);
 };
}
