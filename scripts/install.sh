#!/usr/bin/env bash
# Copy the harness into a project. Does not overwrite files that already exist,
# except it merges nothing: existing files are left alone and listed so you can merge by hand.
# Usage: scripts/install.sh /path/to/project
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$(cd "$1" && pwd)"

items=(
  AGENTS.md CLAUDE.md GOAL.md PROGRESS.md skills.lock.json
  templates prompts scripts .githooks .claude
  .github/workflows/ci-gate.yml .github/workflows/overlap-notify.yml .github/workflows/stale-claims.yml
  .github/CODEOWNERS .github/pull_request_template.md
  docs/decisions/0000-template.md docs/decisions/0001-use-adrs.md docs/INTERVIEW.md
)

skipped=()
for item in "${items[@]}"; do
  if [[ -d "$SRC/$item" ]]; then
    while IFS= read -r -d '' f; do
      rel="${f#$SRC/}"
      if [[ -e "$DEST/$rel" ]]; then skipped+=("$rel"); continue; fi
      mkdir -p "$DEST/$(dirname "$rel")"; cp "$f" "$DEST/$rel"
    done < <(find "$SRC/$item" -type f -print0)
  else
    if [[ -e "$DEST/$item" ]]; then skipped+=("$item"); continue; fi
    mkdir -p "$DEST/$(dirname "$item")"; cp "$SRC/$item" "$DEST/$item"
  fi
done

chmod +x "$DEST"/scripts/*.sh "$DEST"/scripts/hooks/*.sh "$DEST"/.githooks/* 2>/dev/null || true

echo "Installed into $DEST"
if ((${#skipped[@]})); then
  echo "Already existed, not overwritten (merge by hand):"
  printf '  - %s\n' "${skipped[@]}"
fi
cat <<EOF

Next:
  1. Edit GOAL.md and scripts/adr-paths.txt for this project.
  2. Edit .github/CODEOWNERS with your GitHub username.
  3. scripts/setup-labels.sh <owner/repo>
  4. git config core.hooksPath .githooks
  5. Protect main: require PRs, the 'ci-gate' check, and code owner review.
EOF
