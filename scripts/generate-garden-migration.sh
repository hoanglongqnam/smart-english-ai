#!/usr/bin/env bash
set -euo pipefail
test ! -e supabase/.temp/project-ref
mkdir -p bootstrap-output/migrations
shopt -s nullglob
matches=(supabase/migrations/*_daily_vocabulary_garden.sql)
if [ "${#matches[@]}" -eq 0 ]; then
 npx --no-install supabase migration new --help
 npx --no-install supabase migration new daily_vocabulary_garden
 matches=(supabase/migrations/*_daily_vocabulary_garden.sql)
 test "${#matches[@]}" -eq 1
 cp supabase/drafts/daily_vocabulary_garden.sql "${matches[0]}"
else
 test "${#matches[@]}" -eq 1
 cmp supabase/drafts/daily_vocabulary_garden.sql "${matches[0]}"
fi
cp "${matches[0]}" bootstrap-output/migrations/
