// The synthetic app pilot is intentionally impossible on hosted endpoints.
// No browser input, cookie, query parameter or public env flag selects it.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function sharedGardenLabLearner(env){
 if(env?.ENABLE_SHARED_GARDEN_LAB!=='1'||env.VERCEL||env.LEARNING_DB_LOCAL_TEST!=='1'||env.ENABLE_LEARNING!=='1')return null;
 const id=env.SHARED_GARDEN_LAB_LEARNER;
 if(typeof id!=='string'||!uuid.test(id))return null;
 try{
  const api=new URL(env.NEXT_PUBLIC_SUPABASE_URL),db=new URL(env.LEARNING_DB_URL);
  if(api.protocol!=='http:'||!['127.0.0.1','localhost'].includes(api.hostname)||api.username||api.password||api.search||api.hash)return null;
  if(!/^postgres(ql)?:$/.test(db.protocol)||!['127.0.0.1','localhost'].includes(db.hostname)||decodeURIComponent(db.username)!=='smart_english_learning_login'||!db.password||db.search||db.hash)return null;
  return id;
 }catch{return null;}
}

// Mission joins the same explicitly selected Garden learner. No standalone
// Mission-only enablement or wildcard/account override is permitted.
export function sharedMissionLabLearner(env){
 return env?.ENABLE_SHARED_MISSION_LAB==='1'?sharedGardenLabLearner(env):null;
}
