#!/usr/bin/env bash
# Copy approved third-party skills from skills.lock.json into .claude/skills/vendor-<name>,
# at the pinned commit. Skills that are not 'approved' are removed if present.
# Usage: scripts/sync-skills.sh [--check]
#   --check  exit 1 if vendored skills do not match the lock file (for CI)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOCK="$ROOT/skills.lock.json"
DEST="$ROOT/.claude/skills"
CHECK=0
[[ "${1:-}" == "--check" ]] && CHECK=1

command -v jq >/dev/null || { echo "jq is required" >&2; exit 2; }
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

status=0
# A while-read loop, not mapfile, so this runs on the bash 3.2 that ships with macOS.
# The list is read on fd 3 so git and jq inside the loop cannot consume it.
while IFS= read -r name <&3; do
  entry="$(jq -c --arg n "$name" '.skills[] | select(.name==$n)' "$LOCK")"
  st="$(jq -r .status <<<"$entry")"
  target="$DEST/vendor-$name"

  if [[ "$st" != "approved" ]]; then
    if [[ -d "$target" ]]; then
      if (( CHECK )); then echo "FAIL: $name is vendored but not approved" >&2; status=1
      else rm -rf "$target"; echo "removed $name (status: $st)"; fi
    fi
    continue
  fi

  repo="$(jq -r .repo <<<"$entry")"
  commit="$(jq -r .commit <<<"$entry")"
  path="$(jq -r .path <<<"$entry")"
  [[ "$commit" =~ ^[0-9a-f]{40}$ ]] || { echo "FAIL: $name commit is not a full SHA" >&2; status=1; continue; }

  src="$WORK/$(tr / _ <<<"$repo")"
  if [[ ! -d "$src" ]]; then
    git init -q "$src"
    git -C "$src" remote add origin "https://github.com/$repo"
  fi
  git -C "$src" fetch -q --depth 1 origin "$commit"
  rm -rf "$WORK/out" && mkdir -p "$WORK/out"
  git -C "$src" archive "$commit" "$path" | tar -x -C "$WORK/out"

  if (( CHECK )); then
    if ! diff -rq -x SOURCE.txt "$WORK/out/$path" "$target" >/dev/null 2>&1; then
      echo "FAIL: $name does not match pinned commit $commit" >&2; status=1
    else
      echo "ok: $name"
    fi
  else
    rm -rf "$target"
    mkdir -p "$target"
    cp -R "$WORK/out/$path/." "$target/"
    printf 'Vendored from https://github.com/%s/tree/%s/%s\nLicence: %s\n' \
      "$repo" "$commit" "$path" "$(jq -r .license <<<"$entry")" > "$target/SOURCE.txt"
    echo "synced $name @ ${commit:0:12}"
  fi
done 3< <(jq -r '.skills[].name' "$LOCK")

exit $status
