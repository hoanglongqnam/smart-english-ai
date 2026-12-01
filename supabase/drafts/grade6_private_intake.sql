-- Private source intake only. Does not authorize or publish exercises.
begin;
create table private.grade6_intake_drafts (
 source_id text primary key check(source_id ~ '^gs6-[a-z0-9-]{1,115}$'),
 source_digest text not null check(source_digest ~ '^[0-9a-f]{64}$'),
 content_fingerprint text not null unique check(content_fingerprint ~ '^[0-9a-f]{64}$'),
 source_title text not null check(char_length(btrim(source_title)) between 1 and 200),
 source_record jsonb not null check(jsonb_typeof(source_record)='object'),
 prompt text not null check(char_length(btrim(prompt)) between 1 and 1000),
 options text[] not null check(cardinality(options)=4 and array_ndims(options)=1 and array_lower(options,1)=1 and array_position(options,null) is null),
 correct_option smallint not null check(correct_option between 1 and 4),
 explanation_vi text not null check(char_length(btrim(explanation_vi)) between 25 and 1000),
 imported_at timestamptz not null default now(),
 check((source_record->>'id') is not distinct from source_id),
 check((source_record->>'type') is not distinct from 'multiple-choice'),
 check(source_record ?& array['id','type','question','options','correct_answer','explanation','explanation_html','title']),
 check((source_record-array['id','type','question','options','correct_answer','explanation','explanation_html','title'])='{}'::jsonb)
);
alter table private.grade6_intake_drafts enable row level security;
revoke all on private.grade6_intake_drafts from public,anon,authenticated,service_role,smart_english_studio_gateway,smart_english_learning_gateway;
-- Staging only; no grant, RPC, review bypass, or new route.
create trigger grade6_intake_immutable before update or delete on private.grade6_intake_drafts
for each row execute function private.studio_immutable();
commit;
