import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleReadingCatalogEntry} from '../src/modules/studios/reading-catalog.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const snapshot={record:{exerciseVersionId:id(1),publicationId:id(2),objectiveId:id(3),objective:{code:'read-sign',grade:6,cefr:'A1',skill:'reading',statement:'Find explicit information.'},
 exercise:{id:'read-sign',version:1,type:'single-choice',taskKind:'reading-comprehension',prompt:'When does it open?',options:[{id:'option-a',label:'Nine'},{id:'option-b',label:'Eight'}]},
 rubric:{version:'reading-rubric-v1',dimension:'literal',criterion:'The sign says nine.',recallIntent:'none'},reviewId:id(4),rightsReview:{revisionId:id(2),dimension:'rights'}},
 mappings:[],passage:'The library opens at nine.',title:'A library sign'};
test('learner projection omits criterion, review IDs, mapping and private scoring keys',()=>{
 const {activity,learnerView}=assembleReadingCatalogEntry(snapshot);
 assert.equal(activity.rubric.criterion,'The sign says nine.');
 assert.deepEqual(Object.keys(learnerView).sort(),['cefr','exercise','exerciseVersionId','grade','passage','publicationId','title'].sort());
 assert.equal(learnerView.passage,snapshot.passage);
 assert.ok(!JSON.stringify(learnerView).includes('criterion'));
});
test('reject altered review binding and unexpected fields',()=>{
 for(const patch of [{passage:''},{title:' '},{answerKey:{}},{record:{...snapshot.record,rightsReview:{revisionId:id(99),dimension:'rights'}}}])assert.throws(()=>assembleReadingCatalogEntry({...snapshot,...patch}));
});
