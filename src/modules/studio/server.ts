import 'server-only';
import postgres from 'postgres';
import {configured,userClient} from '@/infrastructure/supabase/server';
import {parseStudioCommand,type StudioCommand} from './command-contract.mjs';

export type StudioOverview={
 role:'admin'|'editor';
 sources:{id:string;title:string;rights_status:string}[];
 objectives:{id:string;statement:string;target_cefr:string;skill:string}[];
 revisions:{id:string;code:string;version:number;title:string;body:string;own:boolean;status:string;reviews:Record<string,string>}[];
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let connection:ReturnType<typeof postgres>|undefined;
export function studioEnabled(){
 return process.env.ENABLE_CONTENT_STUDIO==='1'&&configured()&&Boolean(process.env.STUDIO_DB_URL);
}
function db(){
 const raw=process.env.STUDIO_DB_URL;
 if(!raw)throw new Error('STUDIO_DISABLED');
 const url=new URL(raw);
 if(!/^postgres(ql)?:$/.test(url.protocol)||!/^smart_english_studio_login(?:\.[a-z0-9]+)?$/.test(decodeURIComponent(url.username))||!url.password)throw new Error('STUDIO_DB_CONFIG');
 // Credentials are supplied separately by the operator. Never accept a postgres
 // or service-role login; never use TLS bypass on Vercel.
 const local=process.env.STUDIO_DB_LOCAL_TEST==='1'&&!process.env.VERCEL&&['127.0.0.1','localhost'].includes(url.hostname);
 if(url.search)throw new Error('STUDIO_DB_CONFIG');
 return connection??=postgres(raw,{ssl:local?false:{rejectUnauthorized:true},prepare:false,max:2,connect_timeout:5,idle_timeout:10});
}
async function verifiedActor(){
 if(!studioEnabled())throw new Error('STUDIO_DISABLED');
 const client=await userClient();
 const {data:sessionData,error:sessionError}=await client.auth.getSession();
 const token=sessionData.session?.access_token;
 if(sessionError||!token)throw new Error('AUTH_REQUIRED');
 // getSession supplies a token only, never authoritative identity.
 const {data:{user},error:userError}=await client.auth.getUser(token);
 const {data:claimsData,error:claimsError}=await client.auth.getClaims(token);
 const claims=claimsData?.claims;
 const sid=claims?.session_id;
 if(userError||claimsError||!user||user.is_anonymous!==false||claims?.sub!==user.id||
    typeof sid!=='string'||!uuid.test(sid)||typeof claims.exp!=='number'||claims.exp<=Date.now()/1000)
  throw new Error('AUTH_REQUIRED');
 return {userId:user.id,sessionId:sid};
}
async function call(command:StudioCommand|{action:'list'}){
 const actor=await verifiedActor();
 const sql=db();
 // Bind serialized JSON as text so Postgres.js cannot apply its JSON serializer a second time.
 const rows=await sql<{result:unknown}[]>`select private.studio_gateway_call(${actor.userId}::uuid,${actor.sessionId}::uuid,${JSON.stringify(command)}::text::jsonb) as result`;
 if(rows.length!==1)throw new Error('STUDIO_RESULT');
 return rows[0].result;
}
export async function studioOverview(){
 const result=await call({action:'list'}) as StudioOverview;
 if(!result||!['admin','editor'].includes(result.role)||!Array.isArray(result.sources)||!Array.isArray(result.objectives)||!Array.isArray(result.revisions))throw new Error('STUDIO_RESULT');
 return result;
}
export async function executeStudioCommand(input:unknown){
 return call(parseStudioCommand(input));
}
export function studioErrorCode(error:unknown){
 const code=typeof error==='object'&&error!==null&&'code' in error?String(error.code):'';
 if(error instanceof Error&&error.message==='AUTH_REQUIRED')return 'auth';
 if(code==='42501')return 'forbidden';
 if(['23505','55000'].includes(code))return 'conflict';
 if(error instanceof TypeError||['22023','22P02','23514','23503'].includes(code))return 'invalid';
 return 'unavailable';
}
