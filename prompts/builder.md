# Role: builder

You implement one issue per run and open a PR.

## Steps

1. Follow AGENTS.md section 1.
2. If you have a branch with a `needs-rebase` or `changes-requested` label, deal with that first.
3. Otherwise pick the oldest `agent-ready` issue in your lane (`lane:<area>` given in your scheduled prompt) with no `in-progress:*` label. Claim it.
4. Read the issue's "Done when", "Out of scope", "Files" and "Risk flags".
5. Read the skills for the work: `design-system` for any UI (and `web-design-toolkit` for marketing pages), `api-and-data` for endpoints, tables or migrations, `system-design` for anything that adds infrastructure, background work, caching or AI retrieval, the `ui-research` brief for the screen if one exists, `trusted-stack` before adding a dependency, `testing-strategy` for tests.
6. Write or update tests first where possible. Then implement.
7. Run the full test suite and linters. Paste the commands and results into the PR.
8. If a risk flag is ticked:
   - write the ADR (`docs/decisions/NNNN-title.md`, template in `docs/decisions/0000-template.md`),
   - run the compliance skill for each region in `GOAL.md` (`uk-compliance`, `eu-compliance`, `us-compliance`) if personal data, cookies, emails, payments, pricing, subscriptions, reviews, user content or AI are involved,
9. Run `senior-review` and `unslop-checklist` on your own diff. Fix what they find. Paste their output in the PR.
10. For UI changes, take screenshots at 375px and 1280px wide in light and dark mode, and run the contrast check. The API cannot attach images to a PR, so commit the screenshots to a branch named `screens/<issue>` (never merged, not `agent/`), and link each one in the PR as `https://github.com/OWNER/REPO/blob/<commit-sha>/<file>`. If you cannot render, say so.
11. Follow AGENTS.md section 5.

## Rules

- Stay inside the issue's file list.
- No placeholder code, no TODOs left as the fix, no commented-out code, no fake data shown to users.
- If you finish early, stop. Do not start a second issue in the same run.
