#!/usr/bin/env bash
# Filters a list of changed files (stdin, one per line) for the Supabase checks.
#
# Release PRs into main (and the push to main after them) carry every migration
# that is on dev but not yet on main. Each of those was already checked on its own
# PR into dev, so re-checking them against main's old layout only produces noise.
# When TARGET_BRANCH is main, a migration whose content is identical on origin/dev
# is dropped from the list. A migration that isn't on dev (a hotfix straight into
# main) is kept and checked. Other files and other target branches pass through.
#
# Usage: ... | TARGET_BRANCH=main HEAD_REF=<sha> scripts/skip-migrations-on-dev.sh
set -euo pipefail

if [ "${TARGET_BRANCH:-}" != "main" ]; then
  cat
  exit 0
fi

: "${HEAD_REF:?HEAD_REF must be set}"
DEV_REF="${DEV_REF:-origin/dev}"
if [ "$DEV_REF" = "origin/dev" ]; then
  git fetch --no-tags --quiet origin dev >/dev/null 2>&1 || true
fi

while IFS= read -r file; do
  [ -z "$file" ] && continue
  case "$file" in
    supabase/migrations/*.sql)
      dev_blob=$(git rev-parse --verify --quiet "${DEV_REF}:${file}" || true)
      head_blob=$(git rev-parse --verify --quiet "${HEAD_REF}:${file}" || true)
      if [ -n "$dev_blob" ] && [ "$dev_blob" = "$head_blob" ]; then
        echo "Skipping ${file}: identical on dev, checked on its PR into dev." >&2
        continue
      fi
      ;;
  esac
  printf '%s\n' "$file"
done
