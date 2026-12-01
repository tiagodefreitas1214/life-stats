#!/bin/sh
# Life Stats - the one list of paths that may hold personal data.
#
# Reads file paths on stdin, one per line, prints those that match and exits 1 if any did.
# Used by .githooks/pre-commit (the staged files) and by CI (every tracked file), so the two can't drift.
# Change the patterns here only.

blocked=$(grep -E \
  -e '(^|/)data/' \
  -e '(^|/)backups/' \
  -e '\.(db|db-journal|db-wal|db-shm|sqlite|sqlite3|log)$' \
  -e '^(config|settings)\.json$' \
  -e '(^|/)life-stats-[^/]*\.(csv|json)$' \
  -e '(^|/)\.env(\..*)?$')

if [ -n "$blocked" ]; then
  echo "$blocked"
  exit 1
fi
exit 0
