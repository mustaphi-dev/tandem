#!/usr/bin/env bash
# Create the issue and PR labels the harness uses.
# Usage: scripts/setup-labels.sh owner/repo
set -euo pipefail
REPO="$1"

label() { gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force; }

label agent-ready        0E8A16 "Planned and ready for a builder"
label in-progress:builder FBCA04 "Claimed by a builder run"
label in-progress:reviewer FBCA04 "Claimed by a reviewer run"
label paused             D4C5F9 "No commits for 24h. Not reassigned unless the owner says so"
label blocked            B60205 "Waiting on another issue, an owner decision or help"
label needs-rebase       E99695 "Another change touched the same files. Rebase first"
label changes-requested  D93F0B "Reviewer asked for changes"
label ready-for-owner    1D76DB "Reviewer approved. Owner to merge"
label owner-decision     5319E7 "Only the owner can decide this"
label harness-change     000000 "Changes the harness itself. Owner approval required"
label no-adr-needed      C2E0C6 "Owner confirmed no ADR is needed"
label report             BFDADC "Daily report"
label agent-log          BFDADC "Open log issue where planner and reviewer post run entries"
label lane:docs          C5DEF5 "Docs-only work, such as rebuilding docs/INTERVIEW.md"
label lane:backend       C5DEF5 "Backend lane"
label lane:frontend      C5DEF5 "Frontend lane"
label lane:tests         C5DEF5 "Tests lane"
label lane:infra         C5DEF5 "Infra lane"
echo "labels ready on $REPO"
