#!/usr/bin/env bash
# After a push to a branch or main, find other open PRs that touch the same files.
# Comments on each overlapping PR and labels it 'needs-rebase'.
# Usage: scripts/overlap-check.sh <pushed-ref> <base-before-sha>
# Needs: gh (authenticated via GH_TOKEN), jq. Runs in GitHub Actions.
set -euo pipefail

REF="$1"          # e.g. main or agent/12-login
BEFORE="$2"       # sha before the push
NOW="$(git rev-parse HEAD)"

if [[ "$BEFORE" =~ ^0+$ ]]; then
  changed="$(git diff --name-only "origin/main"...HEAD || true)"
else
  changed="$(git diff --name-only "$BEFORE" "$NOW" || true)"
fi
# Per-run log files never conflict, so they are not overlaps.
# PROGRESS.md and HANDOFF.md are kept for repos that still use the old shared files.
changed="$(grep -Ev '^(progress/|handoff/)|(^|/)(PROGRESS|HANDOFF)\.md$' <<<"$changed" || true)"
[[ -z "$changed" ]] && { echo "no file changes that other PRs could conflict with"; exit 0; }

gh pr list --state open --json number,headRefName,files --limit 100 > /tmp/prs.json

jq -c '.[]' /tmp/prs.json | while read -r pr; do
  num="$(jq -r .number <<<"$pr")"
  head="$(jq -r .headRefName <<<"$pr")"
  [[ "$head" == "$REF" ]] && continue
  overlap="$(jq -r '.files[].path' <<<"$pr" | grep -Fx -f <(printf '%s\n' "$changed") || true)"
  if [[ -n "$overlap" ]]; then
    body="Heads up: \`$REF\` was just updated (${NOW:0:7}) and changes files this PR also touches:"$'\n'
    body+="$(sed 's/^/- `/; s/$/`/' <<<"$overlap")"$'\n\n'
    body+="Rebase onto \`origin/main\` before continuing (see AGENTS.md section 1)."
    gh pr comment "$num" --body "$body"
    gh pr edit "$num" --add-label needs-rebase
    echo "flagged PR #$num"
  fi
done
