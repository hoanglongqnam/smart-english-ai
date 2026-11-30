import {readFileSync,writeFileSync} from 'node:fs';
const file=p=>new URL('../'+p,import.meta.url);
const template=readFileSync(file('supabase/platform/platform-rls.test.sql.template'),'utf8');
const patch=readFileSync(file('supabase/platform/rls-auto-enable-acl.sql'),'utf8');
const marker='\\ir ../platform/rls-auto-enable-acl.sql';
if(template.split(marker).length!==3)throw new Error('Expected exactly two patch includes');
const generated='-- Generated from platform-rls.test.sql.template and rls-auto-enable-acl.sql; do not edit.\n'+template.replaceAll(marker,()=>patch.trimEnd());
const target=file('supabase/tests/platform-rls.test.sql');
if(process.argv.includes('--check')){
 if(readFileSync(target,'utf8')!==generated)throw new Error('Generated platform pgTAP test is stale');
}else writeFileSync(target,generated);
