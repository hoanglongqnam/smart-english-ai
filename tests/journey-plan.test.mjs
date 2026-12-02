import test from 'node:test';
import assert from 'node:assert/strict';
import {missionProgress,rootObjectiveSuggestion} from '../src/modules/mastery/journey-plan.mjs';
const mission=(id,stepIndex=0,sessionId=null,completed=false)=>({id,title:id,version:1,stepCount:2,stepIndex,sessionId,completed});
test('resume before new mission and omit completed',()=>{
 const input=[mission('new'),mission('done',2,'done-session',true),mission('started',1,'owned-session')];
 const p=missionProgress(input);
 assert.deepEqual(p,{total:3,completed:1,inProgress:1,next:input[2]});
 assert.equal(missionProgress([input[1]]).next,null);
 assert.equal(missionProgress([]).next,null);
 assert.throws(()=>missionProgress([mission('bad',2,null,false)]));
});
const objectiveId='12345678-1234-1234-1234-123456789abc';
const summary=(correct,incorrect)=>({model:'objective-evidence-v1',objectiveId,uniqueAttempts:correct+incorrect,counts:{independent:correct+incorrect,hinted:0,assisted:0,independentCorrect:correct,independentIncorrect:incorrect},coverage:{distinctExerciseVersions:correct+incorrect,correctOnly:correct,incorrectOnly:incorrect,mixed:0},mastery:'unknown',transfer:'unknown',status:correct+incorrect?'independent-practice-evidence':'no-evidence'});
test('shared adaptive planner chooses diagnostic, transfer or review from actual evidence shape',()=>{
 assert.equal(rootObjectiveSuggestion(summary(0,0)),'diagnostic');
 assert.equal(rootObjectiveSuggestion(summary(1,0)),'transfer-practice');
 assert.equal(rootObjectiveSuggestion(summary(1,1)),'review');
 assert.throws(()=>rootObjectiveSuggestion({...summary(1,1),mastery:'mastered'}));
});
