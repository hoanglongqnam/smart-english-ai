begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(25);
select is((select count(*)::integer from public.cefr_levels),7,'seven CEFR levels');
select is((select ordinal::integer from public.cefr_levels where code='Pre-A1'),0,'Pre-A1 ordering');
select ok((select relrowsecurity from pg_class where oid='public.cefr_levels'::regclass),'CEFR RLS');
select ok(not has_table_privilege('anon','public.cefr_levels','SELECT'),'anon taxonomy denied');
select ok(has_table_privilege('authenticated','public.cefr_levels','SELECT'),'authenticated taxonomy read');
select ok(not has_table_privilege('authenticated','public.cefr_levels','INSERT'),'taxonomy client write denied');
select ok(not has_schema_privilege('authenticated','private','USAGE'),'private schema denied');
select is((select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relkind='r' and c.relname in ('content_sources','curricula','units','learning_objectives','cefr_descriptors','objective_descriptors','concepts','concept_edges','objective_concepts') and c.relrowsecurity),9,'all authoring tables protected');
select ok(not has_table_privilege('authenticated','private.curricula','INSERT'),'no client authoring');
select ok(not has_table_privilege('service_role','private.content_sources','SELECT'),'no blanket service role access');
insert into private.content_sources(id,source_code,title,source_kind,source_version) values ('20000000-0000-4000-8000-000000000001','synthetic-original','Synthetic original','original','draft-1');
select throws_ok($$update private.content_sources set rights_status='approved' where source_code='synthetic-original'$$,'23514',null,'approval requires evidence');
insert into private.curricula(id,code,version,grade,title,source_id) values ('20000000-0000-4000-8000-000000000002','synthetic',1,6,'Synthetic draft','20000000-0000-4000-8000-000000000001');
select throws_ok($$insert into private.curricula(code,version,grade,title,source_id) values ('invalid',1,5,'Invalid','20000000-0000-4000-8000-000000000001')$$,'23514',null,'invalid grade rejected');
select throws_ok($$insert into private.curricula(code,version,grade,title,source_id) values ('synthetic',1,6,'Duplicate','20000000-0000-4000-8000-000000000001')$$,'23505',null,'duplicate curriculum version rejected');
insert into private.units(id,curriculum_id,code,position,title) values ('20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','directions',1,'Directions');
insert into private.learning_objectives(id,unit_id,code,skill,target_cefr,statement) values ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000003','identify-route','listening','A1','Identify a destination after a short spoken instruction.');
select throws_ok($$insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values ('20000000-0000-4000-8000-000000000003','wrong-level','listening','IPS80','Invalid')$$,'23503',null,'CEFR is not IPS');
select throws_ok($$insert into private.learning_objectives(unit_id,code,skill,target_cefr,statement) values ('20000000-0000-4000-8000-000000000003','wrong-skill','grammar','A1','Invalid')$$,'23514',null,'invalid skill rejected');
insert into private.cefr_descriptors(id,source_id,reference_code,cefr_code,skill,original_summary) values
('20000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000001','synthetic-a1','A1','listening','Synthetic local descriptor; not official.'),
('20000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001','synthetic-a2','A2','listening','Synthetic local descriptor; not official.');
select lives_ok($$insert into private.objective_descriptors values ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000005','A1','listening')$$,'same skill and level mapping');
select throws_ok($$insert into private.objective_descriptors values ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000006','A1','listening')$$,'23503',null,'mismatched descriptor rejected');
insert into private.concepts(id,code,title,topo_rank) values
('20000000-0000-4000-8000-000000000007','direction-word','Direction words',0),
('20000000-0000-4000-8000-000000000008','route','Route',1),
('20000000-0000-4000-8000-000000000009','route-sequence','Route sequence',2);
select lives_ok($$insert into private.concept_edges values ('20000000-0000-4000-8000-000000000007',0,'20000000-0000-4000-8000-000000000008',1),('20000000-0000-4000-8000-000000000008',1,'20000000-0000-4000-8000-000000000009',2)$$,'forward edges allowed');
select throws_ok($$insert into private.concept_edges values ('20000000-0000-4000-8000-000000000009',2,'20000000-0000-4000-8000-000000000007',0)$$,'23514',null,'cycle denied by rank');
select throws_ok($$insert into private.concept_edges values ('20000000-0000-4000-8000-000000000009',0,'20000000-0000-4000-8000-000000000007',1)$$,'23503',null,'forged ranks denied');
select throws_ok($$insert into private.concept_edges values ('20000000-0000-4000-8000-000000000007',0,'20000000-0000-4000-8000-000000000007',0)$$,'23514',null,'self edge denied');
select throws_ok($$update private.concepts set topo_rank=3 where code='direction-word'$$,'23503',null,'rank mutation cannot invalidate edge');
select lives_ok($$insert into private.objective_concepts values ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000009')$$,'objective concept mapping');
set local role authenticated;
select is((select count(*)::integer from public.cefr_levels),7,'authenticated can read taxonomy');
select throws_ok($$select * from private.learning_objectives$$,'42501',null,'draft inaccessible');
reset role;
select * from finish();
rollback;
