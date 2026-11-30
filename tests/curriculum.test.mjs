import test from 'node:test';
import assert from 'node:assert/strict';
import {validateObjective,validateConceptEdges} from '../src/modules/curriculum/contract.mjs';
const draft={code:'identify-route',grade:6,cefr:'A1',skill:'listening',statement:'Identify a destination from a short spoken instruction.'};
test('grade and CEFR are independent dimensions',()=>{assert.equal(validateObjective({...draft,grade:9,cefr:'Pre-A1'}).cefr,'Pre-A1');assert.equal(validateObjective(draft).grade,6);});
test('invalid grade, level, skill and untrusted fields rejected',()=>{for(const v of [{...draft,grade:5},{...draft,cefr:'IPS80'},{...draft,skill:'grammar'},{...draft,published:true},{...draft,statement:' '}])assert.throws(()=>validateObjective(v),TypeError);});
test('interaction and mediation separate from four skills',()=>{for(const skill of ['interaction','mediation'])assert.equal(validateObjective({...draft,skill}).skill,skill);});
const graph=[{code:'direction',rank:0},{code:'route',rank:1},{code:'sequence',rank:2}];
test('valid graph, backward cycle, forged target and duplicate edges',()=>{const forward={prerequisite:'direction',target:'route'};assert.equal(validateConceptEdges(graph,[forward,{prerequisite:'route',target:'sequence'}]),true);for(const edges of [[{prerequisite:'sequence',target:'direction'}],[{prerequisite:'route',target:'route'}],[{prerequisite:'missing',target:'route'}],[forward,forward]])assert.throws(()=>validateConceptEdges(graph,edges),TypeError);});
