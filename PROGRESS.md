# Progress log

Every agent appends one entry per run. Newest at the bottom. Keep entries short.

Format:

```
## YYYY-MM-DD HH:MM UTC | <role> | issue #<n> | <status: done | partial | blocked | failed>
- Did:
- Verified (command and result):
- Not verified:
- Next:
- Problems seen (for the improver):
```

---

## 2026-12-19 10:00 UTC | planner | issue #8-#12 | done
- Did: should-we-build-this (BUILD SMALL TEST), ui-research brief and system-design notes for GOAL step 1 (OpenRouter for everyone); spec docs/specs/0001-openrouter-for-everyone.md. Created #8 (ungate connect, frontend), #9 (key limits API, backend), #10 (owner: key defaults + TANDEM_KEY), #11 (blocked by #8 #9 #10: apply defaults + show limits), #12 (owner: Grok/ChatGPT eligibility).
- Verified (command and result): OpenRouter OAuth params limit/expiration/key_label exist and are user-editable (https://openrouter.ai/docs/guides/overview/auth/oauth, fetched 2026-12-19). GET /api/v1/key fields (https://openrouter.ai/docs/api/reference/limits). File lists of agent-ready #8 and #9 do not overlap (src/* + ADR 0002 vs server/api.ts + ADR 0003).
- Not verified: whether TANDEM_KEY is set in production (owner, #10). No real product screens viewed for ui-research (docs and reviews only). No app run.
- Next: builders on #8 and #9 in parallel; #11 after #8, #9 merge and #10 is answered. Next planner run: privacy notice page (no notice exists; needed for prelaunch-audit), then step 3 paste-a-key.
- Problems seen (for the improver): prompts/planner.md asks for a PROGRESS entry and AGENTS.md for HANDOFF.md on every branch; for the planner-log docs branch a HANDOFF.md at repo root would land on main. Clarify where planner handoff goes.

## 2026-12-19 10:05 UTC | builder | issue #9 | done
- Did: added `GET /api/accounts/:id/limits` (OpenRouter key limit, remaining, usage, expiry, free tier), tests, ADR-0003 (proposed).
- Verified (command and result): `npm test` 189 pass 0 fail; `npm run typecheck` exit 0; `node --test tests/account-limits.test.mjs` 5 pass; `bash scripts/check-adr.sh origin/main` passed.
- Not verified: a call against the real OpenRouter API (shape checked against docs only); CI run.
- Next: review; owner accepts ADR-0003, then rebuild `docs/INTERVIEW.md`; UI issue for the Accounts tab.
- Problems seen (for the improver): AGENTS.md §6 asks for an INTERVIEW.md rebuild on ADR change, but planner file lists do not include `docs/INTERVIEW.md`, and interview-explainer only reads accepted ADRs. Repo has no lint script and prettier defaults disagree with house style.

## 2026-12-19 10:21 UTC | reviewer | PR #13, #15, #16 (issues #8, #9) | done
- Did: independent review of #13 (planner docs), #15 (issue #9, limits API), #16 (issue #8, OpenRouter for everyone). Verdicts: #13 approve (`ready-for-owner`); #15 request changes (`changes-requested`): `server/api.ts:313` GET unlinks a key on OpenRouter 401, against api-and-data "GET never changes anything", low impact, clears with owner acceptance or dropping the unlink; #16 request changes (`changes-requested`): no privacy notice while OpenRouter and model providers become recipients for all users (UK/EU area A FAIL), clears with owner acceptance in the PR or a privacy-notice issue landing first. Reviews posted as COMMENT because GitHub rejects APPROVE/REQUEST_CHANGES on the owner's own PRs (HTTP 422).
- Verified (command and result): fresh detached worktrees; #15 `npm test` 189/189 pass, `npm run typecheck` exit 0; #16 `npm test` 186/186 pass, typecheck exit 0; CI gate success on all three heads. Mutation checks: each of 4 mutations to the #15 route and 2 to #16 made its tests fail. Contrast: dark `#a48bff` on `#151515` 6.71, old `#6846e9` 3.17.
- Not verified: live OpenRouter OAuth or `/api/v1/key`; running app; screen-reader announcement of the #16 disconnect notice; `TANDEM_KEY` in production (#10).
- Next: owner decides on the two blockers and ADR-0002/0003; follow-ups: dark `--accent` token in `src/theme.css`, `README.md:59` stale dev-gate text, privacy notice, rebuild `docs/INTERVIEW.md` after ADRs are accepted.
- Problems seen (for the improver): (1) agents' PRs are opened with the owner's account, so reviewer verdicts can only be COMMENT reviews plus labels; (2) #15 and #16 both add a root `HANDOFF.md` and all PRs append at the same place in `PROGRESS.md`, so every merge after the first conflicts; (3) no security skill in `skills.lock.json` is approved, so none ran; (4) reviewer has no issue or branch, so this entry needs its own PR.

## 2026-12-19 10:29 UTC | builder | issue #9 | done
- Did: changes requested on PR #15 (owner decision): removed the key unlink on an OpenRouter 401 from `GET /api/accounts/:id/limits`; test 4 now asserts 401 and the key kept; ADR-0003 updated (GET has no side effects). Rebase onto origin/main 369e408 was tested locally (clean, `npm test` 189/189, typecheck exit 0) but not pushed, because pushing it needs a force-push; the branch stays on 1b73ede.
- Verified (command and result): new test 4 failed on the old code, passes now; `npm test`, `npm run typecheck`, `bash scripts/check-adr.sh origin/main` (results in the PR comment).
- Not verified: a call against the real OpenRouter API.
- Next: re-review of PR #15; owner accepts ADR-0003, then rebuild `docs/INTERVIEW.md`.
- Problems seen (for the improver): the coordinator said main was unchanged, but it had moved to 369e408 (PR #14). The rebase was clean.

## 2026-12-19 10:32 UTC | planner | issue #19-#21 | done
- Did: The owner asked for a privacy notice before PR #16 (reviewer blocking finding UK/EU area A). Created #19 (owner-decision: controller, contact, ICO fee, representatives, lawful basis, retention, account deletion, age, transfers, effective date), #20 (agent-ready, lane:frontend: public/privacy.html linked from AuthPage and Welcome; final text blocked by #19), and #21 (blocked by #20 and #16: links from Integrations and Settings). Commented on PR #16, #8 and #19.
- Verified (command and result): files of open PRs via `gh api repos/mustaphi-dev/tandem/pulls/{14,15,16}/files`. #20's files (public/privacy.html, AuthPage.tsx, Welcome.tsx, auth.css, welcome.css, tests/privacy-notice.test.mjs) overlap none of them. Recipients taken from the code: server/bedrock.ts, server/api.ts, server/oauth.ts, server/search.ts (Wikipedia), server/drive.ts (Google). Stored data from migrations/. Browser storage from src/account.ts, src/main.tsx, src/split.js, src/components/Welcome.tsx.
- Not verified: what the Amplify sign-in client stores in the browser (left to the #20 builder); whether Bedrock stores or trains on prompts (the builder must cite AWS).
- Next: builder on #20 (draft PR until #19 is answered); #16 merges after #20; then #21 and #11 (both touch Integrations.tsx, run them in sequence).
- Problems seen (for the improver): there is no delete-account feature, so deletion rights depend on an email route (asked in #19, Q7). overlap-notify flags every PR because all of them append to PROGRESS.md.

## 2026-12-19 10:40 UTC | reviewer | PR #15 (issue #9) | done
- Did: re-review of PR #15 at fc71fd3 after the owner amended #9 (a 401 must leave the key in place). Verdict: approve. Posted as a COMMENT review, added `ready-for-owner`, and `changes-requested` was already gone. Blocker cleared: `server/api.ts:312-313` no longer unlinks, test 4 asserts the key stays, and ADR-0003 drops the cross-site-delete risk and explains why. Nits for the builder or owner: the PR body still says "401 unlinks", and `PROGRESS.md:26` on the branch says it was rebased, but the rebase was never pushed.
- Verified (command and result): fresh detached worktree, `npm ci` ok, `npm test` 189/189 pass, `npm run typecheck` exit 0. Test 4 against `server/api.ts` from 33422dc fails (actual undefined, expected 'key-work'). CI gate on fc71fd3 succeeded and tested the merge `12d1ac1` (fc71fd3 into 369e408): 189/189 pass. The diff does not overlap with #14's files, so being 2 commits behind is not a real risk.
- Not verified: live OpenRouter `/api/v1/key` and its rate limit. Branch protection settings: the API returns 403, because the private repo is not on GitHub Pro.
- Next: the owner edits the PR #15 body, decides about `needs-rebase` (force-push or merge as it is), and accepts ADR-0003, then rebuilds `docs/INTERVIEW.md`.
- Problems seen (for the improver): a builder that cannot force-push cannot clear `needs-rebase` on its own branch. Either allow `git push --force-with-lease` on `agent/*` branches the agent created, or switch to merging main into the branch. CI does not run `npm run typecheck`.

## 2026-12-19 11:19 UTC | reviewer | PR #31 (issue #28) | done
- Did: independent review of PR #31 (last visit) at 4941b39. Verdict: request changes (`changes-requested`), posted as a COMMENT review: https://github.com/mustaphi-dev/tandem/pull/31#pullrequestreview-6423180468. Only blocker is compliance, same as #16: a new personal data item (last-visit date) with no privacy notice on main (UK/EU area A FAIL). It clears when draft PR #27 (already lists the date) merges first, or the owner accepts in writing. Code: no blockers. Agreed with the builder's three deviations (wider backfill, UTC backfill date, day-scoped Set). Non-blocking: no test for the "parallel first requests write once" claim; ADR-0005:75-76 understates the lost-write worst case; auth-only users never get a row (note for #29); #32 merge order may need `server/deletion.ts` added to #28's files.
- Verified (command and result): fresh detached worktree, `npm ci` ok, `npm test` 199/199, `npm run typecheck` exit 0, `bash scripts/check-adr.sh origin/main` passed, CI gate success on 4941b39. All six migrations applied on a throwaway PostgreSQL 18.4 (TZ America/Los_Angeles), last_visit as one query: 4 backfilled rows at the UTC date, RLS on. `recordVisit` through the real `pg` driver: insert, forward, backward ignored, 20 parallel calls correct. Mutations: forward-only guard removed, write awaited, local date (non-UTC TZ), `seen.clear()` removed: all caught; `seen.add` moved after the await: not caught.
- Not verified: Amplify Postgres version and a real deploy of the migration; Amplify instance lifecycle from a primary AWS source (only the aws-amplify skill references, which say instances are not frozen per request).
- Next: owner merges #27 first or accepts in #31; then re-review for approval. Whichever of #24/#28 merges second adds `last_visit` to deletion.
- Problems seen (for the improver): PR #31 got a `needs-rebase` label although its head already contains origin/main f70e332. The reviewer-log branch has no HANDOFF.md, so the merge took main's copy (keeping "the branch's copy" would have deleted it from main). No security skill is approved, so none ran.
