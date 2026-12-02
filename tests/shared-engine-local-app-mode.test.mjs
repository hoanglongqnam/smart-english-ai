import test from 'node:test';
import assert from 'node:assert/strict';
import {sharedGardenLabLearner,sharedMissionLabLearner,readingStudioLabConfig,readingAssessmentLabConfig,vocabularyStudioLabLearner,readingAssessmentLabActivities} from '../src/modules/shared-learning/local-app-mode.mjs';
const id='11111111-2222-3333-4444-555555555555';
const base={ENABLE_SHARED_GARDEN_LAB:'1',LEARNING_DB_LOCAL_TEST:'1',ENABLE_LEARNING:'1',SHARED_GARDEN_LAB_LEARNER:id,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',LEARNING_DB_URL:'postgresql://smart_english_learning_login:synthetic@localhost:54322/postgres'};
test('explicit local synthetic learner only',()=>assert.equal(sharedGardenLabLearner(base),id));
test('default off, even when other local flags exist',()=>assert.equal(sharedGardenLabLearner({...base,ENABLE_SHARED_GARDEN_LAB:undefined}),null));
test('never on Vercel or hosted Supabase',()=>{
 for(const override of [{VERCEL:'1'},{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'},{LEARNING_DB_URL:'postgresql://smart_english_learning_login:synthetic@db.example.com/postgres'}])assert.equal(sharedGardenLabLearner({...base,...override}),null);
});
test('requires exact restricted login, local test and single canonical UUID',()=>{
 for(const override of [{LEARNING_DB_LOCAL_TEST:'0'},{ENABLE_LEARNING:'0'},{SHARED_GARDEN_LAB_LEARNER:'*'},{SHARED_GARDEN_LAB_LEARNER:id+','+id},{LEARNING_DB_URL:'postgresql://postgres:synthetic@localhost:54322/postgres'},{LEARNING_DB_URL:'postgresql://smart_english_learning_login:synthetic@localhost:54322/postgres?sslmode=disable'}])assert.equal(sharedGardenLabLearner({...base,...override}),null);
});

test('Mission requires separate opt-in for the same local Garden learner',()=>{
 assert.equal(sharedMissionLabLearner(base),null);
 assert.equal(sharedMissionLabLearner({...base,ENABLE_SHARED_MISSION_LAB:'1'}),id);
 for(const override of [{ENABLE_SHARED_GARDEN_LAB:'0'},{VERCEL:'1'},{LEARNING_DB_LOCAL_TEST:'0'},{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'},{SHARED_GARDEN_LAB_LEARNER:'*'}])assert.equal(sharedMissionLabLearner({...base,ENABLE_SHARED_MISSION_LAB:'1',...override}),null);
});

test('Reading preview requires independent local learner and immutable exercise selection',()=>{
 const exercise='22222222-3333-4444-5555-666666666666';
 const env={...base,ENABLE_READING_STUDIO_LAB:'1',READING_STUDIO_LAB_LEARNER:id,READING_STUDIO_LAB_EXERCISE:exercise};
 assert.equal(readingStudioLabConfig(base),null);
 assert.deepEqual(readingStudioLabConfig({...env,ENABLE_SHARED_GARDEN_LAB:'0'}),{learnerId:id,exerciseId:exercise});
 for(const override of [{ENABLE_READING_STUDIO_LAB:'0'},{VERCEL:'1'},{LEARNING_DB_LOCAL_TEST:'0'},{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'},{READING_STUDIO_LAB_LEARNER:'*'},{READING_STUDIO_LAB_EXERCISE:'*'},{READING_STUDIO_LAB_EXERCISE:undefined}])assert.equal(readingStudioLabConfig({...env,...override}),null);
});

test('assessment requires independent exact learner, mission and exercise, no hosted activation',()=>{
 const exercise='22222222-3333-4444-5555-666666666666',mission='33333333-4444-5555-6666-777777777777';
 const env={...base,ENABLE_READING_ASSESSMENT_LAB:'1',READING_ASSESSMENT_LAB_LEARNER:id,READING_ASSESSMENT_LAB_EXERCISE:exercise,READING_ASSESSMENT_LAB_MISSION:mission};
 assert.equal(readingAssessmentLabConfig(base),null);
 assert.deepEqual(readingAssessmentLabConfig({...env,ENABLE_SHARED_GARDEN_LAB:'0'}),{learnerId:id,exerciseId:exercise,missionId:mission});
 for(const override of [{ENABLE_READING_ASSESSMENT_LAB:'0'},{VERCEL:'1'},{READING_ASSESSMENT_LAB_MISSION:'*'},{READING_ASSESSMENT_LAB_EXERCISE:undefined},{READING_ASSESSMENT_LAB_LEARNER:'*'},{LEARNING_DB_LOCAL_TEST:'0'},{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'}])assert.equal(readingAssessmentLabConfig({...env,...override}),null);
});

test('Vocabulary Studio requires separate opt-in for the exact shared Garden learner',()=>{
 assert.equal(vocabularyStudioLabLearner(base),null);
 const env={...base,ENABLE_VOCABULARY_STUDIO_LAB:'1'};
 assert.equal(vocabularyStudioLabLearner(env),id);
 for(const override of [{ENABLE_SHARED_GARDEN_LAB:'0'},{ENABLE_VOCABULARY_STUDIO_LAB:'0'},{VERCEL:'1'},{LEARNING_DB_LOCAL_TEST:'0'},{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'},{SHARED_GARDEN_LAB_LEARNER:'*'},{LEARNING_DB_URL:'postgresql://postgres:synthetic@localhost:54322/postgres'}])assert.equal(vocabularyStudioLabLearner({...env,...override}),null);
});

test('Reading activity allowlist is bounded and bound to one verified local learner',()=>{
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const env={...base,ENABLE_READING_ASSESSMENT_LAB:'1',READING_ASSESSMENT_LAB_LEARNER:id,READING_ASSESSMENT_LAB_EXERCISE:uid(1),READING_ASSESSMENT_LAB_MISSION:uid(2)};
 const v={key:'cloze',exerciseId:uid(3),missionId:uid(4)};
 const withList=items=>({...env,READING_ASSESSMENT_LAB_VARIANTS:JSON.stringify(items)});
 assert.equal(readingAssessmentLabActivities(env).length,1);
 assert.deepEqual(readingAssessmentLabActivities(withList([v]))[1],{...v,learnerId:id});
 for(const items of [[v,v],[{...v,key:'literal'}],[{...v,key:'*'}],[{...v,exerciseId:uid(1)}],[{...v,missionId:uid(2)}],[{...v,learnerId:uid(99)}],[{...v,missionId:'*'}],Array(5).fill(v),{}])assert.deepEqual(readingAssessmentLabActivities(withList(items)),[]);
 assert.deepEqual(readingAssessmentLabActivities({...withList([v]),VERCEL:'1'}),[]);
 assert.deepEqual(readingAssessmentLabActivities({...env,READING_ASSESSMENT_LAB_VARIANTS:'bad'}),[]);
});
