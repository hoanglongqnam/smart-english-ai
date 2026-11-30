import 'server-only';
import {userClient} from './server';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function verifiedActor(){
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
 return {userId:user.id,sessionId:sid,isAnonymous:false as const};
}
