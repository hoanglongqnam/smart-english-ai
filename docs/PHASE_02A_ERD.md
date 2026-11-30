# Physical Phase 02A ERD
public.cefr_levels(code PK, ordinal unique); authenticated SELECT only.
private.content_sources(id PK, source_code UNIQUE): provenance and rights evidence.
private.curricula(id PK, unique code/version/grade, source FK) → units(id PK, unique curriculum/code and position) → learning_objectives(id PK, unit FK, unique unit/code, CEFR FK).
private.cefr_descriptors(id PK, source FK, CEFR FK, unique source/reference_code), objective_descriptors(PK objective/descriptor, composite FK level/skill).
private.concepts(id PK, code unique, topo_rank, unique id/rank), concept_edges(PK prerequisite/concept, both composite FKs, strict rank increase), objective_concepts(PK objective/concept, FKs).
All FKs default NO ACTION; no implicit cascading delete of curriculum or evidence. Index reverse FK paths where needed. Draft taxonomy references mutable for now; publication snapshots and review history not yet implemented. All private tables RLS enabled and no policies/grants for API roles. DB operator only until server authorization design. No role changes.
