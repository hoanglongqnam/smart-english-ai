#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C
test ! -e supabase/.temp/project-ref
mkdir -p bootstrap-output/migrations
shopt -s nullglob
matches=(supabase/migrations/*_shared_engine_mapping_ledger.sql)
if [ "${#matches[@]}" -eq 0 ]; then
 npx --no-install supabase migration new --help
 npx --no-install supabase migration new shared_engine_mapping_ledger
 matches=(supabase/migrations/*_shared_engine_mapping_ledger.sql)
 test "${#matches[@]}" -eq 1
 cp supabase/drafts/shared_engine_mapping_ledger.sql "${matches[0]}"
fi
test "${#matches[@]}" -eq 1
name="$(basename "${matches[0]}")"
[[ "$name" =~ ^[0-9]{14}_shared_engine_mapping_ledger\.sql$ ]]
[[ "$name" > "20261201000021_daily_vocabulary_garden.sql" ]]
cmp supabase/drafts/shared_engine_mapping_ledger.sql "${matches[0]}"
sha256sum "${matches[0]}"
cp "${matches[0]}" bootstrap-output/migrations/
