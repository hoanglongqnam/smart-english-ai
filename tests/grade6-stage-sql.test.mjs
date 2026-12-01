import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareGrade6Staging,stagingSql} from '../automation/grade6-stage-sql.mjs';
const row={id:'gs6-synthetic-01',type:'multiple-choice',title:'Unit 01 synthetic',question:'<p>Choose the word.</p>',options:['one','two','three','four'],correct_answer:'two',explanation:'Giải thích tiếng Việt đủ dài cho thử nghiệm.',explanation_html:'<p>Giải thích tiếng Việt đủ dài cho thử nghiệm.</p>'};
test('stages exact source and normalizes only safe markup',()=>{
 const [x]=prepareGrade6Staging([row]);assert.equal(x.prompt,'Choose the word.');assert.equal(x.correct_option,2);assert.deepEqual(x.source_record,row);assert.match(x.source_digest,/^[a-f0-9]{64}$/);
 const sql=stagingSql([row]);assert.match(sql,/on conflict\(source_id\) do nothing/);assert.match(sql,/intake conflict/);assert.doesNotMatch(sql,/insert into public\./);
});
test('fails closed on duplicate, invalid key, markup and changed explanation',()=>{
 for(const rows of [[row,row],[row,{...row,id:'gs6-synthetic-02',options:['two','one','three','four']}],[{...row,correct_answer:'unknown'}],[{...row,question:'<u>word</u>'}],[{...row,explanation_html:'<p>Different explanation, no match.</p>'}]])assert.throws(()=>prepareGrade6Staging(rows),TypeError);
});
