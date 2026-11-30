#!/usr/bin/env bash
set -euo pipefail
# Run only in isolated local/CI checkout, never linked hosted project.
test ! -e supabase/.temp/project-ref
mkdir -p bootstrap-output
if [ ! -f supabase/config.toml ]; then
  npx --no-install supabase init --help
  npx --no-install supabase init
fi
if ! compgen -G 'supabase/migrations/*.sql' >/dev/null; then
  npx --no-install supabase migration new --help
  npx --no-install supabase migration new foundation_identity
  migration=$(find supabase/migrations -maxdepth 1 -name '*_foundation_identity.sql' -print -quit)
  test -n "$migration"
  cp supabase/drafts/foundation.sql "$migration"
fi
# Artifact must contain only checked config/migration, no local runtime secrets.
cp supabase/config.toml bootstrap-output/config.toml
mkdir -p bootstrap-output/migrations
cp supabase/migrations/*.sql bootstrap-output/migrations/
