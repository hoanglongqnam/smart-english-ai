#!/usr/bin/env bash
set -euo pipefail
# Run only in isolated local/CI checkout, never linked hosted project.
test ! -e supabase/.temp/project-ref
mkdir -p bootstrap-output
if [ ! -f supabase/config.jsonc ]; then
  test ! -f supabase/config.json
  test ! -f supabase/config.toml
  npx --no-install supabase init --help
  npx --no-install supabase init
fi
test -s supabase/config.jsonc
npx --no-install supabase config validate --help
npx --no-install supabase config validate
if ! compgen -G 'supabase/migrations/*.sql' >/dev/null; then
  npx --no-install supabase migration new --help
  npx --no-install supabase migration new foundation_identity
  migration=$(find supabase/migrations -maxdepth 1 -name '*_foundation_identity.sql' -print -quit)
  test -n "$migration"
  cp supabase/drafts/foundation.sql "$migration"
fi
# No linked project or runtime secrets are exported.
cp supabase/config.jsonc bootstrap-output/config.jsonc
mkdir -p bootstrap-output/migrations
cp supabase/migrations/*.sql bootstrap-output/migrations/
