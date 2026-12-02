#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C
test ! -e supabase/.temp/project-ref
mode="${1:-generate}"
[[ "$mode" == generate || "$mode" == --verify-only ]]
shopt -s nullglob
matches=(supabase/migrations/*_reading_catalog.sql)
if [ "${#matches[@]}" -eq 0 ]; then
 if [[ "$mode" == --verify-only ]]; then
  echo 'HOLD: commit the exact CLI-generated reading catalog migration artifact'
  exit 1
 fi
 npx --no-install supabase migration new --help
 npx --no-install supabase migration new reading_catalog
 matches=(supabase/migrations/*_reading_catalog.sql)
 test "${#matches[@]}" -eq 1
 cp supabase/drafts/reading_catalog.sql "${matches[0]}"
fi
test "${#matches[@]}" -eq 1
name="$(basename "${matches[0]}")"
[[ "$name" =~ ^[0-9]{14}_reading_catalog\.sql$ ]]
[[ "$name" > "20261201031243_shared_engine_integration.sql" ]]
cmp supabase/drafts/reading_catalog.sql "${matches[0]}"
sha256sum "${matches[0]}"
if [[ "$mode" == --verify-only ]]; then
 git ls-files --error-unmatch "${matches[0]}"
else
 mkdir -p bootstrap-output/migrations
 cp "${matches[0]}" bootstrap-output/migrations/
fi
