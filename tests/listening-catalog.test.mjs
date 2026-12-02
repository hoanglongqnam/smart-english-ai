import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleListeningCatalogEntry} from '../src/modules/studios/listening-catalog.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const audio=id(4),transcript=id(5),review=id(6),publication=id(7),digest='a'.repeat(64),td='b'.repeat(64);
const fixture=()=>({
 title:'Meeting announcement',
 record:{exerciseVersionId:id(1),publicationId:publication,objectiveId:id(2),
 objective:{code:'listen-meeting',grade:6,cefr:'A1',skill:'listening',statement:'Identify a detail in an announcement.'},
 exercise:{id:'listen-detail',version:1,type:'single-choice',prompt:'When is the meeting?',options:[{id:'option-a',label:'Nine'},{id:'option-b',label:'Ten'}]},
 audio:{revisionId:audio,publicationId:publication,durationMs:18000},
 rubric:{version:'listening-rubric-v1',dimension:'detail',criterion:'Locate the stated time.'},reviewId:id(3),
 rightsReview:{reviewId:review,revisionId:audio,dimension:'rights'}},
 media:{revisionId:audio,objectKey:'listening/'+audio+'/'+digest+'.mp3',sha256:digest,mime:'audio/mpeg',bytes:12000},
 transcript:{revisionId:transcript,audioRevisionId:audio,sha256:td,body:'The meeting starts at nine.'},
 review:{reviewId:review,audioRevisionId:audio,audioSha256:digest,transcriptRevisionId:transcript,transcriptSha256:td,decision:'approve'}
});
test('learner view excludes private transcript, path, digests and internal rubric',()=>{
 const result=assembleListeningCatalogEntry(fixture());
 assert.deepEqual(Object.keys(result.learnerView).sort(),['audio','cefr','exercise','exerciseVersionId','grade','publicationId','title'].sort());
 assert.deepEqual(result.learnerView.audio,{revisionId:audio,durationMs:18000});
 const s=JSON.stringify(result.learnerView);
 for(const v of [digest,td,'The meeting starts','objectKey','criterion','reviewId','answerKey'])assert.ok(!s.includes(v));
 assert.ok(Object.isFrozen(result.media));assert.ok(Object.isFrozen(result.learnerView.audio));
});
test('reject arbitrary URLs, traversal, wrong revision, MIME, hash and size',()=>{
 for(const patch of [{objectKey:'https://example.invalid/audio'},{objectKey:'../a.mp3'},{revisionId:id(99)},{mime:'text/html'},{sha256:'bad'},{bytes:0},{bytes:20000001},{bytes:1.5},{url:'https://example.invalid'}]){
  const f=fixture();assert.throws(()=>assembleListeningCatalogEntry({...f,media:{...f.media,...patch}}));
 }
});
test('review must bind exact audio and transcript versions and digests',()=>{
 for(const patch of [{reviewId:id(99)},{audioRevisionId:id(99)},{audioSha256:td},{transcriptRevisionId:id(99)},{transcriptSha256:digest},{decision:'reject'}]){
  const f=fixture();assert.throws(()=>assembleListeningCatalogEntry({...f,review:{...f.review,...patch}}));
 }
});
test('reject transcript mismatch, invalid shape and extra projection fields',()=>{
 for(const patch of [{audioRevisionId:id(99)},{revisionId:id(99)},{sha256:digest},{body:''},{body:'x'.repeat(12001)},{public:true}]){
  const f=fixture();assert.throws(()=>assembleListeningCatalogEntry({...f,transcript:{...f.transcript,...patch}}));
 }
 const f=fixture();assert.throws(()=>assembleListeningCatalogEntry({...f,approved:true}));
});
