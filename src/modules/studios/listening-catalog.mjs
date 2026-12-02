// Server-only projection boundary; not an authorization or media delivery service.
import {listeningActivity} from './listening-contract.mjs';
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=v=>typeof v==='string'&&uuid.test(v);
const hash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const text=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const invalid=()=>{throw new TypeError('invalid listening catalog projection');};
const extensions=Object.freeze({'audio/mpeg':'mp3','audio/ogg':'ogg','audio/wav':'wav'});
// Input must be an actor/session-bound, authoritative active catalog snapshot.
// The storage adapter must independently verify exact object bytes and review
// binding before serving. These checks do not authenticate the snapshot.
export function assembleListeningCatalogEntry(snapshot){
 if(!exact(snapshot,['record','title','media','transcript','review'])||!text(snapshot.title,200))invalid();
 const activity=listeningActivity(snapshot.record);
 const {media,transcript,review}=snapshot;
 const revisionId=activity.audio.revisionId;
 if(!exact(media,['revisionId','objectKey','sha256','mime','bytes'])||media.revisionId!==revisionId||
 !hash(media.sha256)||!Object.hasOwn(extensions,media.mime)||
 !Number.isSafeInteger(media.bytes)||media.bytes<1||media.bytes>20000000||
 media.objectKey!=='listening/'+revisionId+'/'+media.sha256+'.'+extensions[media.mime])invalid();
 if(!exact(transcript,['revisionId','audioRevisionId','sha256','body'])||!id(transcript.revisionId)||
 transcript.audioRevisionId!==revisionId||!hash(transcript.sha256)||!text(transcript.body,12000))invalid();
 if(!exact(review,['reviewId','audioRevisionId','audioSha256','transcriptRevisionId','transcriptSha256','decision'])||
 review.reviewId!==snapshot.record.rightsReview.reviewId||review.audioRevisionId!==revisionId||
 review.audioSha256!==media.sha256||review.transcriptRevisionId!==transcript.revisionId||
 review.transcriptSha256!==transcript.sha256||review.decision!=='approve')invalid();
 // Explicit allowlist. Never serialize the entire server object to a learner.
 const learnerView=Object.freeze({exerciseVersionId:activity.exerciseVersionId,publicationId:activity.publicationId,
  title:snapshot.title.trim(),exercise:activity.exercise,grade:activity.objective.grade,cefr:activity.objective.cefr,
  audio:Object.freeze({revisionId,durationMs:activity.audio.durationMs})});
 return Object.freeze({activity,learnerView,media:Object.freeze({...media}),transcript:Object.freeze({...transcript})});
}
