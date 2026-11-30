-- Phase 02A: authoring taxonomy, private by default. No learner data or published exercises.
begin;
create table public.cefr_levels (
 code text primary key check(code in ('Pre-A1','A1','A2','B1','B2','C1','C2')),
 ordinal smallint not null unique check(ordinal between 0 and 6),
 check((code,ordinal) in (('Pre-A1',0),('A1',1),('A2',2),('B1',3),('B2',4),('C1',5),('C2',6)))
);
alter table public.cefr_levels enable row level security;
revoke all on public.cefr_levels from public,anon,authenticated,service_role;
grant select on public.cefr_levels to authenticated;
create policy cefr_read on public.cefr_levels for select to authenticated using (true);
insert into public.cefr_levels values ('Pre-A1',0),('A1',1),('A2',2),('B1',3),('B2',4),('C1',5),('C2',6);

create table private.content_sources (
 id uuid primary key default gen_random_uuid(),
 source_code text not null unique check(source_code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 title text not null check(char_length(btrim(title)) between 1 and 240),
 source_kind text not null check(source_kind in ('original','reference','licensed','public_domain')),
 source_uri text check(source_uri is null or source_uri ~ '^https://[^[:space:]]+$'),
 source_version text not null check(char_length(btrim(source_version)) between 1 and 120),
 rights_status text not null default 'unverified' check(rights_status in ('unverified','approved','rejected')),
 rights_evidence text,
 check(rights_status<>'approved' or coalesce(char_length(btrim(rights_evidence)),0)>0)
);
create table private.curricula (
 id uuid primary key default gen_random_uuid(),
 code text not null check(code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 version integer not null check(version>0),
 grade smallint not null check(grade between 6 and 9),
 title text not null check(char_length(btrim(title)) between 1 and 200),
 source_id uuid not null references private.content_sources(id),
 unique(code,version,grade)
);
create index curricula_source_idx on private.curricula(source_id);
create table private.units (
 id uuid primary key default gen_random_uuid(),
 curriculum_id uuid not null references private.curricula(id),
 code text not null check(code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 position integer not null check(position>0),
 title text not null check(char_length(btrim(title)) between 1 and 200),
 unique(curriculum_id,code), unique(curriculum_id,position)
);
create table private.learning_objectives (
 id uuid primary key default gen_random_uuid(),
 unit_id uuid not null references private.units(id),
 code text not null check(code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 skill text not null check(skill in ('listening','reading','speaking','writing','interaction','mediation')),
 target_cefr text not null references public.cefr_levels(code),
 statement text not null check(char_length(btrim(statement)) between 1 and 600),
 unique(unit_id,code),
 unique(id,target_cefr,skill)
);
create index learning_objectives_cefr_idx on private.learning_objectives(target_cefr);
create table private.cefr_descriptors (
 id uuid primary key default gen_random_uuid(),
 source_id uuid not null references private.content_sources(id),
 reference_code text not null check(char_length(btrim(reference_code)) between 1 and 120),
 cefr_code text not null references public.cefr_levels(code),
 skill text not null check(skill in ('listening','reading','speaking','writing','interaction','mediation')),
 original_summary text not null check(char_length(btrim(original_summary)) between 1 and 600),
 unique(source_id,reference_code), unique(id,cefr_code,skill)
);
create index cefr_descriptors_level_idx on private.cefr_descriptors(cefr_code);
create table private.objective_descriptors (
 objective_id uuid not null,
 descriptor_id uuid not null,
 cefr_code text not null,
 skill text not null,
 primary key(objective_id,descriptor_id),
 foreign key(objective_id,cefr_code,skill) references private.learning_objectives(id,target_cefr,skill),
 foreign key(descriptor_id,cefr_code,skill) references private.cefr_descriptors(id,cefr_code,skill)
);
create index objective_descriptors_descriptor_idx on private.objective_descriptors(descriptor_id,cefr_code,skill);
-- Rank is a topological order, not an IPS or proficiency score.
-- Composite foreign keys enforce both actual ranks; strict inequality makes cycles
-- impossible even under concurrent inserts, without a recursive trigger or lock.
create table private.concepts (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check(code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
 title text not null check(char_length(btrim(title)) between 1 and 200),
 topo_rank integer not null check(topo_rank>=0),
 unique(id,topo_rank)
);
create table private.concept_edges (
 prerequisite_id uuid not null,
 prerequisite_rank integer not null,
 concept_id uuid not null,
 concept_rank integer not null,
 primary key(prerequisite_id,concept_id),
 foreign key(prerequisite_id,prerequisite_rank) references private.concepts(id,topo_rank),
 foreign key(concept_id,concept_rank) references private.concepts(id,topo_rank),
 check(prerequisite_id<>concept_id and prerequisite_rank<concept_rank)
);
create index concept_edges_target_idx on private.concept_edges(concept_id,concept_rank);
create table private.objective_concepts (
 objective_id uuid not null references private.learning_objectives(id),
 concept_id uuid not null references private.concepts(id),
 primary key(objective_id,concept_id)
);
create index objective_concepts_concept_idx on private.objective_concepts(concept_id);
-- No authoring privileges until the restricted server workflow in Phase 02B.
do $acl$
declare t text;
begin
 foreach t in array array['content_sources','curricula','units','learning_objectives','cefr_descriptors','objective_descriptors','concepts','concept_edges','objective_concepts']
 loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end
$acl$;
commit;
