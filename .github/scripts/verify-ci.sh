#!/usr/bin/env bash
# Fails unless the commit being released came from a merged pull request whose required checks passed.
# CI only runs on pull requests, so the checks are attached to the pull request's head commit, not to the merge commit on main.
# Needs GH_TOKEN. REQUIRED lists the check names (space separated).
set -euo pipefail

repo=${GITHUB_REPOSITORY:?set GITHUB_REPOSITORY}
sha=${1:-${GITHUB_SHA:?pass a commit or set GITHUB_SHA}}
required=${REQUIRED:-check secret-scan e2e commit-format images}

head=$(gh api "repos/$repo/commits/$sha/pulls" --jq '[.[] | select(.merged_at != null)][0].head.sha // empty')
if [ -z "$head" ]; then
  echo "Commit $sha is not the result of a merged pull request, so no CI result belongs to it."; exit 1
fi

runs=$(gh api --paginate "repos/$repo/commits/$head/check-runs?per_page=100" --jq '.check_runs[] | {name, conclusion, completed_at}' | jq -s .)
missing=0
for name in $required; do
  # A re-run adds a new check run with the same name, so the latest one counts.
  conclusion=$(jq -r --arg n "$name" '[.[] | select(.name == $n)] | sort_by(.completed_at) | last | .conclusion // "missing"' <<<"$runs")
  echo "$name: $conclusion"
  [ "$conclusion" = "success" ] || missing=1
done
[ "$missing" -eq 0 ] || { echo "CI did not pass on pull request head $head."; exit 1; }
echo "CI passed on pull request head $head."
