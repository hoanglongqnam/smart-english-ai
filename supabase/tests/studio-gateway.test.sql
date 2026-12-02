begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(18);
insert into auth.users(id,email) values ('30000000-0000-4000-8000-000000000001','studio-author@example.invalid'),('30000000-0000-4000-8000-000000000002','studio-reviewer@example.invalid'),('30000000-0000-4000-8000-000000000003','studio-student@example.invalid');
insert into private.user_roles(user_id,role) values ('30000000-0000-4000-8000-000000000001','editor'),('30000000-0000-4000-8000-000000000001','admin'),('30000000-0000-4000-8000-000000000002','admin'),('30000000-0000-4000-8000-000000000003','student');
insert into private.content_sources(id,source_code,title,source_kind,source_version,rights_status,rights_evidence) values ('30000000-0000-4000-8000-000000000004','studio-original','Synthetic original','original','1','approved','Synthetic test rights only'),('30000000-0000-4000-8000-000000000008','studio-unverified','Unverified synthetic','reference','1','unverified',null);
insert into private.curricula(id,code,version,grade,title,source_id) values ('30000000-0000-4000-8000-000000000005','studio-curriculum',1,6,'Synthetic draft','30000000-0000-4000-8000-000000000004');
insert into private.units(id,curriculum_id,code,position,title) values ('30000000-0000-4000-8000-000000000006','30000000-0000-4000-8000-000000000005','studio-directions',1,'Directions');
insert into private.learning_objectives(id,unit_id,code,skill,target_cefr,statement) values ('30000000-0000-4000-8000-000000000007','30000000-0000-4000-8000-000000000006','read-route','reading','A1','Identify a destination from short written directions.');


insert into auth.sessions(id,user_id,not_after) values
 ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',now()+interval '1 hour'),('40000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',now()+interval '1 hour'),
 ('40000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003',now()+interval '1 hour'),('40000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000001',now()-interval '1 minute');
select ok(not has_function_privilege('authenticated','private.studio_gateway_call(uuid,uuid,jsonb)','EXECUTE'),'client gateway denied');
select ok(not has_function_privilege('service_role','private.studio_gateway_call(uuid,uuid,jsonb)','EXECUTE'),'service role gateway denied');
select ok(not has_table_privilege('smart_english_studio_gateway','private.content_revisions','SELECT'),'gateway cannot read table directly');
select ok(not has_function_privilege('smart_english_studio_gateway','private.studio_publish(uuid,uuid)','EXECUTE'),'gateway cannot call operator directly');
-- Test-only pgTAP access; rolled back with fixtures.
grant usage on schema extensions to smart_english_studio_gateway;
-- Supabase PG17 migration/test owner is not a superuser. Role creation grants
-- ADMIN but not SET membership by default. This membership is test-only;
-- the enclosing rollback removes it, without changing the hosted gateway ACL.
grant smart_english_studio_gateway to current_user with set true;
set local role smart_english_studio_gateway;
select is(private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','{"action":"list"}'::jsonb)->>'role','admin','valid staff session');
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','{"action":"list"}'::jsonb)$$,'42501',null,'session bound to user');
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000004','{"action":"list"}'::jsonb)$$,'42501',null,'expired session denied');
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000003','{"action":"list"}'::jsonb)$$,'42501',null,'student denied');
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','{"action":"submit","itemCode":"gateway-route","version":1,"sourceId":"30000000-0000-4000-8000-000000000004","objectiveId":"30000000-0000-4000-8000-000000000007","title":"Synthetic route","body":"Walk straight to the park.","actor":"30000000-0000-4000-8000-000000000002"}'::jsonb)$$,'22023',null,'forged actor field denied');
select lives_ok($$select set_config('test.studio_revision',private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','{"action":"submit","itemCode":"gateway-route","version":1,"sourceId":"30000000-0000-4000-8000-000000000004","objectiveId":"30000000-0000-4000-8000-000000000007","title":"Synthetic route","body":"Walk straight to the park."}'::jsonb)->>'revisionId',true)$$,'valid draft submission');
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','{"action":"submit","itemCode":"gateway-route","version":1,"sourceId":"30000000-0000-4000-8000-000000000004","objectiveId":"30000000-0000-4000-8000-000000000007","title":"Synthetic route","body":"Walk straight to the park."}'::jsonb)$$,'55000',null,'stale version rejected');
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',jsonb_build_object('action','review','revisionId',current_setting('test.studio_revision')::uuid,'dimension','pedagogy','decision','approve','note','Synthetic review'))$$,'42501',null,'self review denied');
select lives_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',jsonb_build_object('action','review','revisionId',current_setting('test.studio_revision')::uuid,'dimension','pedagogy','decision','approve','note','Synthetic review'))$$,'independent review');
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',jsonb_build_object('action','publish','revisionId',current_setting('test.studio_revision')::uuid))$$,'55000',null,'one review insufficient');
select lives_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',jsonb_build_object('action','review','revisionId',current_setting('test.studio_revision')::uuid,'dimension','rights','decision','approve','note','Synthetic rights'))$$,'rights review');
select lives_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',jsonb_build_object('action','publish','revisionId',current_setting('test.studio_revision')::uuid))$$,'approved publication');
reset role;
delete from private.user_roles where user_id='30000000-0000-4000-8000-000000000002' and role='admin';
set local role smart_english_studio_gateway;
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',jsonb_build_object('action','withdraw','revisionId',current_setting('test.studio_revision')::uuid,'note','Denied'))$$,'42501',null,'revoked admin denied');
reset role;
delete from auth.sessions where id='40000000-0000-4000-8000-000000000001';
set local role smart_english_studio_gateway;
select throws_ok($$select private.studio_gateway_call('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','{"action":"list"}'::jsonb)$$,'42501',null,'deleted session denied');
reset role;
select * from finish();
rollback;
