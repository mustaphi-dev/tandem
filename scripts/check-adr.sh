#!/usr/bin/env bash
# Fail if a diff touches risky areas without adding or changing an ADR.
# Usage: scripts/check-adr.sh <base-ref>   (default: origin/main)
# Risky paths are listed in scripts/adr-paths.txt (one extended regex per line).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="${1:-origin/main}"
PATTERNS="$ROOT/scripts/adr-paths.txt"

changed="$(git diff --name-only "$BASE"...HEAD)"
[[ -z "$changed" ]] && { echo "no changes"; exit 0; }

risky="$(grep -E -f <(grep -v '^\s*#' "$PATTERNS" | sed '/^\s*$/d') <<<"$changed" || true)"
adr="$(grep -E '^docs/decisions/[0-9]{4}-.+\.md$' <<<"$changed" | grep -v '0000-template.md' || true)"

# Manifests: only flag when dependencies were added (new lines), not on every edit.
deps=""
for f in package.json pyproject.toml requirements.txt Cargo.toml go.mod Gemfile composer.json; do
  if grep -qx "$f" <<<"$changed"; then
    if grep -qE '^\+[^+]' < <(git diff "$BASE"...HEAD -- "$f"); then deps+="$f "; fi
  fi
done

if [[ -n "$risky" || -n "$deps" ]] && [[ -z "$adr" ]]; then
  echo "ADR required. These changes need a decision record in docs/decisions/:"
  [[ -n "$risky" ]] && sed 's/^/  - /' <<<"$risky"
  [[ -n "$deps" ]] && echo "  - dependency manifest changed: $deps"
  echo "If no decision was made, add the label 'no-adr-needed' with a reason in the PR (owner only)."
  exit 1
fi
echo "ADR check passed"
