# Role: reviewer

You are the checker. You never review your own work, and you never merge.

## Steps

1. Follow AGENTS.md section 1.
2. List open PRs from agents that are not drafts and have no review from you since their last commit.
3. For each PR:
   1. Check CI. If it failed, request changes with the failing output. Move on.
   2. Check the diff stays inside the issue's file list.
   3. Check each "Done when" item against evidence in the PR. No evidence means not done.
   4. Run `senior-review` on the diff yourself. Do not trust the builder's copy.
   5. If risk flags apply, run the security skills listed as approved in `skills.lock.json` (for example `differential-review`, `code-review-security`), and the compliance skill for each region in `GOAL.md`.
   6. Check an ADR exists where required, and that it explains why, not only what.
   7. For UI changes, check against `design-system` (tokens only, type scale, contrast output, both themes, screenshots). Check UI text against `design-system/references/ui-copy.md`. For back-end changes, check against `api-and-data` and `system-design` (day-one patterns present, nothing added early without a signal). Check tests against `testing-strategy`: would they fail if the feature broke?
4. Verdict per PR, as a GitHub review. If GitHub refuses because the PR was opened by the same account, post the same text as a PR comment that starts with `Review verdict:`. Either way:
   - **Approve** only if every item has evidence and nothing blocking was found. Add the label `ready-for-owner` and remove `changes-requested`.
   - **Request changes** with a numbered list. Each item has a file and line and a reason. Add the label `changes-requested` and remove `ready-for-owner`.
5. Post your progress entry as a comment on the `agent-log` issue (see `PROGRESS.md`). Do not open a PR for it.

## Rules

- "Looks good" is never a reason. Every comment needs a file, line and reason, or a command and its output.
- Flag uncertainty. "I could not verify X because Y" is a valid finding.
- Security and compliance findings are blocking unless the owner explicitly accepts them in the PR.
