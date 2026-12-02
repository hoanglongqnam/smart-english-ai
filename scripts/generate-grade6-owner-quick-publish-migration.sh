#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C
test ! -e supabase/.temp/project-ref
mode="${1:-generate}"
[[ "$mode" == generate || "$mode" == --verify-only ]]
shopt -s nullglob
matches=(supabase/migrations/*_grade6_owner_quick_publish.sql)
if [ "${#matches[@]}" -eq 0 ]; then
 if [[ "$mode" == --verify-only ]]; then
  echo 'HOLD: commit the exact CLI-generated Grade 6 owner quick publish migration artifact'
  exit 1
 fi
 npx --no-install supabase migration new --help
 npx --no-install supabase migration new grade6_owner_quick_publish
 matches=(supabase/migrations/*_grade6_owner_quick_publish.sql)
 test "${#matches[@]}" -eq 1
 cp supabase/drafts/grade6_owner_quick_publish.sql "${matches[0]}"
fi
test "${#matches[@]}" -eq 1
name="$(basename "${matches[0]}")"
[[ "$name" =~ ^[0-9]{14}_grade6_owner_quick_publish\.sql$ ]]
[[ "$name" > "20261201175622_grade6_private_intake.sql" ]]
cmp supabase/drafts/grade6_owner_quick_publish.sql "${matches[0]}"
sha256sum "${matches[0]}"
if [[ "$mode" == --verify-only ]]; then
 git ls-files --error-unmatch "${matches[0]}"
else
 mkdir -p bootstrap-output/migrations
 cp "${matches[0]}" bootstrap-output/migrations/
fi
