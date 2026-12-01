// The synthetic app pilot is intentionally impossible on hosted endpoints.
// No browser input, cookie, query parameter or public env flag selects it.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function localLearningLabLearner(env,flag,id){
 if(flag!=='1'||env?.VERCEL||env?.LEARNING_DB_LOCAL_TEST!=='1'||env?.ENABLE_LEARNING!=='1')return null;
 if(typeof id!=='string'||!uuid.test(id))return null;
 try{
  const api=new URL(env.NEXT_PUBLIC_SUPABASE_URL),db=new URL(env.LEARNING_DB_URL);
  if(api.protocol!=='http:'||!['127.0.0.1','localhost'].includes(api.hostname)||api.username||api.password||api.search||api.hash)return null;
  if(!/^postgres(ql)?:$/.test(db.protocol)||!['127.0.0.1','localhost'].includes(db.hostname)||decodeURIComponent(db.username)!=='smart_english_learning_login'||!db.password||db.search||db.hash)return null;
  return id;
 }catch{return null;}
}

export function sharedGardenLabLearner(env){
 return localLearningLabLearner(env,env?.ENABLE_SHARED_GARDEN_LAB,env?.SHARED_GARDEN_LAB_LEARNER);
}

// Reading preview has an independent explicit synthetic learner and exercise.
// No query parameter, cookie or browser input chooses either identifier.
export function readingStudioLabConfig(env){
 const learnerId=localLearningLabLearner(env,env?.ENABLE_READING_STUDIO_LAB,env?.READING_STUDIO_LAB_LEARNER);
 const exerciseId=env?.READING_STUDIO_LAB_EXERCISE;
 return learnerId&&typeof exerciseId==='string'&&uuid.test(exerciseId)?Object.freeze({learnerId,exerciseId}):null;
}

// Mission joins the same explicitly selected Garden learner. No standalone
// Mission-only enablement or wildcard/account override is permitted.
export function sharedMissionLabLearner(env){
 return env?.ENABLE_SHARED_MISSION_LAB==='1'?sharedGardenLabLearner(env):null;
}

 // Separate assessment pilot: no browser-selected learner, exercise or mission.
export function readingAssessmentLabConfig(env){
 const learnerId=localLearningLabLearner(env,env?.ENABLE_READING_ASSESSMENT_LAB,env?.READING_ASSESSMENT_LAB_LEARNER);
 const exerciseId=env?.READING_ASSESSMENT_LAB_EXERCISE,missionId=env?.READING_ASSESSMENT_LAB_MISSION;
 return learnerId&&typeof exerciseId==='string'&&uuid.test(exerciseId)&&typeof missionId==='string'&&uuid.test(missionId)?Object.freeze({learnerId,exerciseId,missionId}):null;
}

// Vocabulary Studio is another presentation of the SAME canonical Garden session.
// It cannot select a different learner or enable legacy reviews independently.
export function vocabularyStudioLabLearner(env){
 return env?.ENABLE_VOCABULARY_STUDIO_LAB==='1'?sharedGardenLabLearner(env):null;
}

// Bounded server-configured synthetic activities, all for the same learner.
// A browser may choose a listed label, never supply a target or mission ID.
export function readingAssessmentLabActivities(env){
 const base=readingAssessmentLabConfig(env);
 if(!base)return [];
 const list=[Object.freeze({...base,key:'literal'})];
 try{
  const raw=env.READING_ASSESSMENT_LAB_VARIANTS;
  if(raw===undefined||raw==='')return Object.freeze(list);
  if(typeof raw!=='string'||raw.length>2048)return [];
  const variants=JSON.parse(raw);
  if(!Array.isArray(variants)||variants.length>4)return [];
  for(const v of variants){
   if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==3||
    !['cloze','open-cloze','gapped','context'].includes(v.key)||
    typeof v.exerciseId!=='string'||!uuid.test(v.exerciseId)||typeof v.missionId!=='string'||!uuid.test(v.missionId)||
    list.some(x=>x.key===v.key||x.exerciseId===v.exerciseId||x.missionId===v.missionId))return [];
   list.push(Object.freeze({...v,learnerId:base.learnerId}));
  }
  return Object.freeze(list);
 }catch{return [];}
}

export function listeningMissionLabConfig(env){
 const learnerId=localLearningLabLearner(env,env?.ENABLE_LISTENING_MISSION_LAB,env?.LISTENING_MISSION_LAB_LEARNER);
 const missionId=env?.LISTENING_MISSION_LAB_MISSION;
 return learnerId&&typeof missionId==='string'&&uuid.test(missionId)?Object.freeze({learnerId,missionId}):null;
}

export function writingStudioLabLearner(env){
 return localLearningLabLearner(env,env?.ENABLE_WRITING_STUDIO_LAB,env?.WRITING_STUDIO_LAB_LEARNER);
}

export function writingMissionLabConfig(env){
 const learnerId=localLearningLabLearner(env,env?.ENABLE_WRITING_MISSION_LAB,env?.WRITING_MISSION_LAB_LEARNER);
 const missionId=env?.WRITING_MISSION_LAB_MISSION;
 return learnerId&&typeof missionId==='string'&&uuid.test(missionId)?Object.freeze({learnerId,missionId}):null;
}

export function speakingStudioLabLearner(env){
 return localLearningLabLearner(env,env?.ENABLE_SPEAKING_STUDIO_LAB,env?.SPEAKING_STUDIO_LAB_LEARNER);
}

export function companionLabLearner(env){
 return localLearningLabLearner(env,env?.ENABLE_COMPANION_LAB,env?.COMPANION_LAB_LEARNER);
}

// Durable engagement missions use the canonical Mission engine. Only the configured lab learner can start them.
export function engagementMissionLabConfigs(env){
 const learnerId=env?.ENABLE_ENGAGEMENT_LAB==='1'?companionLabLearner(env):null;
 if(!learnerId)return [];
 const values=[{key:'arena',missionId:env.ENGAGEMENT_ARENA_MISSION,objectiveId:env.ENGAGEMENT_ARENA_OBJECTIVE},{key:'mini-game',missionId:env.ENGAGEMENT_GAME_MISSION,objectiveId:env.ENGAGEMENT_GAME_OBJECTIVE}];
 if(values.some(v=>!uuid.test(v.missionId??'')||!uuid.test(v.objectiveId??''))||values[0].missionId===values[1].missionId||values[0].objectiveId===values[1].objectiveId)return [];
 return values.map(v=>Object.freeze({...v,learnerId}));
}
