#!/usr/bin/env bash
# Reads commit subjects on stdin and fails on any that is not Conventional Commits.
# The type decides the release (see .releaserc.json), so a wrong one silently skips or inflates a release.
set -euo pipefail

pattern='^(feat|fix|perf|refactor|revert|docs|test|chore|ci|style|build)(\([a-z0-9._,-]+\))?!?: .+'

if [ "${1:-}" = "--self-test" ]; then
  ok() { printf '%s\n' "$1" | "$0" >/dev/null 2>&1 || { echo "should pass: $1"; exit 1; }; }
  bad() { ! printf '%s\n' "$1" | "$0" >/dev/null 2>&1 || { echo "should fail: $1"; exit 1; }; }
  ok 'feat(web): add a thing'; ok 'fix!: drop a field'; ok 'ci(deploy): approve in the environment'; ok 'chore: x'
  bad 'Update README'; bad 'feat add a thing'; bad 'Feat(web): capital type'; bad 'fix(web):no space'
  echo "commit-format self-test passed"; exit 0
fi

bad=0
while IFS= read -r subject; do
  [ -z "$subject" ] && continue
  if ! [[ "$subject" =~ $pattern ]]; then
    echo "Not a Conventional Commit: $subject"; bad=1
  fi
done
[ "$bad" -eq 0 ] || { echo "Use type(scope): summary. Types: feat fix perf refactor revert docs test chore ci style build."; exit 1; }
