import test from 'node:test';
import assert from 'node:assert/strict';
import {accountDisplayName,dailyPromptKey} from '../src/modules/home/account-display.mjs';
test('profile takes precedence over Google metadata; display only',()=>{
 assert.equal(accountDisplayName('  Minh  Anh  ','Google Name'),'Minh Anh');
 assert.equal(accountDisplayName(null,'Tên Google'),'Tên Google');
 assert.equal(accountDisplayName({},null,''),'Học viên');
 assert.equal(accountDisplayName('A'.repeat(100)).length,64);
 assert.equal(accountDisplayName('A\u202EB'),'AB');
});
test('daily prompt marker is isolated by account and server day',()=>{
 assert.notEqual(dailyPromptKey('one','2026-12-02'),dailyPromptKey('two','2026-12-02'));
 assert.notEqual(dailyPromptKey('one','2026-12-02'),dailyPromptKey('one','2026-12-03'));
});
