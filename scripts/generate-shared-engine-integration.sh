#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C
test ! -e supabase/.temp/project-ref
mode="${1:-generate}"
[[ "$mode" == generate || "$mode" == --verify-only ]]
shopt -s nullglob
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
{
 printf '%s\n' 'begin;' '-- Shared engine integration: schema only; release and data cutover require approval.'
 for name in gateway recall_store mission_adapter garden_adapter daily_picker; do
  printf '\n-- Source: shared_engine_%s.sql\n' "$name"
  cat "supabase/drafts/shared_engine_$name.sql"
  printf '\n'
 done
 printf '%s\n' '-- Do not silently project existing Mission flow before release approval.' 'alter table private.mission_rewards disable trigger shared_project_mission_reward;' 'commit;'
} > "$tmp"
matches=(supabase/migrations/*_shared_engine_integration.sql)
if [ "${#matches[@]}" -eq 0 ]; then
 if [[ "$mode" == --verify-only ]]; then
  echo 'HOLD: commit the reviewed CLI-generated shared-engine integration migration artifact'
  exit 1
 fi
 npx --no-install supabase migration new --help
 npx --no-install supabase migration new shared_engine_integration
 matches=(supabase/migrations/*_shared_engine_integration.sql)
 test "${#matches[@]}" -eq 1
 cp "$tmp" "${matches[0]}"
fi
test "${#matches[@]}" -eq 1
name="$(basename "${matches[0]}")"
[[ "$name" =~ ^[0-9]{14}_shared_engine_integration\.sql$ ]]
[[ "$name" > "20261201020628_shared_engine_mapping_ledger.sql" ]]
cmp "$tmp" "${matches[0]}"
sha256sum "${matches[0]}"
if [[ "$mode" == --verify-only ]]; then
 git ls-files --error-unmatch "${matches[0]}"
else
 mkdir -p bootstrap-output/migrations
 cp "${matches[0]}" bootstrap-output/migrations/
fi
