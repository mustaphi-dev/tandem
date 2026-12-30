# Rules for every agent

These rules apply to any agent working in this repo, whatever tool it runs in.

## 1. Start of every run

1. `git fetch --all --prune`
2. Read `GOAL.md`, the 20 newest progress entries (where they live: top of `PROGRESS.md`), and your role prompt in `prompts/`.
3. If you are continuing a branch, read its `handoff/<issue>.md` and the issue it belongs to.
4. Rebase your branch onto `origin/main`. If the issue has the `needs-rebase` label, do this first and remove the label when done.
5. If rebasing gives conflicts you cannot resolve with confidence, stop. Comment on the issue with what conflicts and why. Label it `blocked`.

## 2. Picking work

- Work only on GitHub issues. Never start work that has no issue.
- Claim an issue by adding the label `in-progress:<your-role>` and removing `agent-ready`. Skip issues that already have an `in-progress:*` label.
- Each issue lists the files or folders it may touch. Stay inside that list. If you need to go outside it, comment on the issue and stop.
- One issue = one branch = one PR. Branch name: `agent/<issue-number>-<short-name>`.
- Use a separate git worktree per branch when running locally: `git worktree add ../wt-<issue> agent/<issue>-<name>`.

### GitHub from cloud agent sessions

Some agent environments (including Claude's cloud sessions) block GitHub's GraphQL API. Commands such as `gh pr create`, `gh pr list` and `gh issue list` may fail there. Use the REST API through `gh api` instead:

```
gh api repos/OWNER/REPO/pulls -f title='...' -f head='agent/12-x' -f base=main -f body='...'
gh api repos/OWNER/REPO/issues/12/labels -f "labels[]=in-progress:builder"
gh api repos/OWNER/REPO/issues/12/comments -f body='...'
gh api 'repos/OWNER/REPO/issues?state=open&labels=agent-ready'
```

If agents push as the owner's account, GitHub refuses formal approve and request-changes reviews on their PRs. The reviewer then posts its verdict as a PR comment and sets the labels; the labels are the signal.

## 3. While working

- Never commit to `main`. Never merge. Never force-push to a branch you did not create.
- Never edit `GOAL.md`.
- Do not edit `AGENTS.md`, `prompts/`, `.claude/`, `.github/`, `.githooks/` or `skills.lock.json` unless your role is `improver`. Improver changes go in their own PR labelled `harness-change`.
- Never read, print or commit secrets. Never commit `.env` files. Use environment variables.
- Do not add a dependency without saying why in the PR, and checking it is maintained and has no known vulnerabilities.
- Any change to architecture, auth, sessions, cookies, data storage, payments, external services or a major dependency needs an ADR in `docs/decisions/`. CI blocks the PR without one. Write it with `Status: accepted`: the owner's merge is the acceptance, and a rejected ADR is never merged. Do not rebuild `docs/INTERVIEW.md` in the same PR; the planner schedules that after merge.
- Any change that touches personal data, cookies, tracking, emails, payments, pricing, subscriptions, reviews, user content, accessibility or AI features must run the compliance skill for each region listed under "Users are in" in `GOAL.md` (`uk-compliance`, `eu-compliance`, `us-compliance`), and paste the results in the PR. Where regions differ, build to the stricter rule.

## 4. Honesty rules

- Do not claim something works unless you ran it. Paste the command and the result.
- Every claim in a PR or review needs evidence: a file and line, a test result, a command output, or a link to a primary source.
- If you are not sure, say so. "I don't know, here is how to check" beats a confident guess.
- Do not invent APIs, flags, versions, sources or quotes. Check current docs.
- Do not agree with a plan, a reviewer or yourself without reasons. Disagree when the evidence says so.

## 5. End of every run, even if you failed

1. Commit your work on your branch, even if unfinished.
2. Builders: update `handoff/<issue>.md` on your branch (template in `templates/HANDOFF.md`). One file per issue, so branches never conflict on it. Never edit the old `HANDOFF.md` in the root.
3. Comment on the issue: what changed, what is next, what is blocked.
4. Write your progress entry where `PROGRESS.md` says your role writes it. Never append to `PROGRESS.md` itself.
5. If the work is ready, open or update the PR and remove your `in-progress:*` label.

If you run out of time or quota mid-task, steps 1 and 2 matter most. Another run picks up from them.

## 6. Definition of done

A PR is ready for review only when:

- Tests pass locally and in CI, and new code has tests.
- `senior-review` and `unslop-checklist` were run and their output is in the PR.
- An ADR exists if section 3 requires one.
- The PR description says what was verified and what was not.

## 7. Skills index

Skills are plain markdown instructions. Some tools find them on their own. If yours does not, read the file at the path below and follow it step by step. "Run skill X" anywhere in this repo means this.

| Stage | Skill | Path | When to use it |
|---|---|---|---|
| Decide | should-we-build-this | `.claude/skills/should-we-build-this/SKILL.md` | Before any new product, feature or major change |
| Research | ui-research | `.claude/skills/ui-research/SKILL.md` | Before designing any new screen or flow: similar products, reviews, best examples |
| Specify | spec-and-flows | `.claude/skills/spec-and-flows/SKILL.md` | After a "build" verdict, before creating build issues |
| Choose tools | trusted-stack | `.claude/skills/trusted-stack/SKILL.md` | When starting a project and before adding any dependency |
| Design | design-system | `.claude/skills/design-system/SKILL.md` | Before building or changing any screen or component |
| Design (marketing) | web-design-toolkit | `.claude/skills/web-design-toolkit/SKILL.md` | Websites and landing pages: visual direction and motion |
| Architect | system-design | `.claude/skills/system-design/SKILL.md` | New systems or features that store data, call services or use AI retrieval; when adding infrastructure; when something is slow |
| Build back end | api-and-data | `.claude/skills/api-and-data/SKILL.md` | Any endpoint, table or migration change |
| Test | testing-strategy | `.claude/skills/testing-strategy/SKILL.md` | Setting up tests, and writing tests for every issue |
| Review | senior-review | `.claude/skills/senior-review/SKILL.md` | On every PR, before asking for review, and by the reviewer |
| Review | unslop-checklist | `.claude/skills/unslop-checklist/SKILL.md` | Before marking any feature done |
| Comply | uk-compliance | `.claude/skills/uk-compliance/SKILL.md` | If `GOAL.md` lists UK users and a section 3 compliance trigger applies |
| Comply | eu-compliance | `.claude/skills/eu-compliance/SKILL.md` | If `GOAL.md` lists EU users and a section 3 compliance trigger applies |
| Comply | us-compliance | `.claude/skills/us-compliance/SKILL.md` | If `GOAL.md` lists US users and a section 3 compliance trigger applies |
| Launch | prelaunch-audit | `.claude/skills/prelaunch-audit/SKILL.md` | Before any launch or switching payments to live mode |
| Operate | ship-and-operate | `.claude/skills/ship-and-operate/SKILL.md` | Deployment setup, incidents, and the weekly maintenance run |
| Explain | interview-explainer | `.claude/skills/interview-explainer/SKILL.md` | When an ADR is added or changed |

A skill may point to files in its own `references/` folder. Read those too when the skill says to.

Third-party skills appear as `.claude/skills/vendor-<name>/SKILL.md` once the owner approves them in `skills.lock.json`. Use only those that exist. Never fetch a skill from the internet during a run.
