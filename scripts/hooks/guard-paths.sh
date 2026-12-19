#!/usr/bin/env bash
# Claude Code PreToolUse hook. Blocks edits to owner-only files and env files.
# Reads the tool call as JSON on stdin. Exit code 2 blocks the call and shows stderr to the agent.
set -euo pipefail

input="$(cat)"
path="$(jq -r '.tool_input.file_path // .tool_input.path // empty' <<<"$input")"
[[ -z "$path" ]] && exit 0

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
rel="${path#"$root"/}"

case "$rel" in
  GOAL.md)
    echo "GOAL.md is owner-only. Open an owner-decision issue instead." >&2; exit 2 ;;
  .env|.env.*|*/.env|*/.env.*)
    [[ "$rel" == *.env.example ]] && exit 0
    echo "Do not write .env files. Use .env.example for names only." >&2; exit 2 ;;
esac

exit 0
