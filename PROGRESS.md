# Progress log

Do not append to this file. Each run writes its own file, so parallel PRs never conflict here.

## Where entries go

- **builder and improver:** a new file `progress/YYYY-MM-DD-HHMM-<role>-<issue>.md`, committed in the run's PR. Use the run's UTC start time.
- **planner and reviewer:** a comment on the open issue labelled `agent-log` (create it if none is open: title `Agent log`, label `agent-log`). They open no PR just for a log.
- **reporter:** the daily report issue is its log.

To read recent entries: the newest files in `progress/` on `origin/main` and on open `agent/*` branches, plus the comments on the `agent-log` issue. While there are fewer than 20, carry on from the end of this file.

## Format

```
## YYYY-MM-DD HH:MM UTC | <role> | issue #<n> | <status: done | partial | blocked | failed>
- Did:
- Verified (command and result):
- Not verified:
- Next:
- Problems seen (for the improver):
```

Entries below this line are from before this rule and stay as history.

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

## 2026-12-19 11:10 UTC | builder | issue #24 | done
- Did: Added `server/deletion.ts` (`deleteAccount`: data in one transaction, then the auth user; A1 and B1 from #23; returns `deleted` or `auth_failed`), `tests/account-deletion.test.mjs` (9 tests), ADR-0004, and `@aws-amplifygen3/auth-js` as a direct dependency.
- Verified (command and result): `npm test` 198/198 pass; `npm run typecheck` clean; `bash scripts/check-adr.sh origin/main` passed. Five mutations (dropping the challenges, turns or member delete, the B1 update, or the 404 handling) each failed at least one test.
- Not verified: whether the deployed role may call auth admin; the deployed JWT lifetime (15m is BetterAuth's default and matches `src/account.ts`); backup retention.
- Next: review; `last_visit` goes into `deleteAccount` with whichever of #24 and #28 merges second; #25 adds the route and UI.
- Problems seen (for the improver): the interview-explainer step can't run in a builder PR when `docs/INTERVIEW.md` isn't in the issue's file list.

## 2026-12-19 11:24 UTC | builder | issue #24 | done
- Did: Fixed the PR #32 review findings. "Already deleted" now needs a 404 with code `USER_NOT_FOUND`. `deleteAccount` throws on an empty owner. The test `dump()` orders by `t::text`. ADR-0004 is updated.
- Verified (command and result): the two new tests failed on the old code (2 fail, 9 pass) and pass after the fix. `npm test` 200/200 pass; `npm run typecheck` clean.
- Not verified: the same open items as the earlier entry (the auth admin permission on a deployed backend, the JWT lifetime, backups).
- Next: re-review.
- Problems seen (for the improver): none.

## 2026-12-19 11:40 UTC | builder | issue #34 | blocked
- Did: tombstone table, `markDeleted`/`isDeleted` (24 h), `/api` middleware 401 for deleted owners, 6 tests, ADR-0007 (proposed). Draft PR.
- Verified (command and result): `node --test tests/tombstone.test.mjs` 6/6 pass. Mutations caught: check removed, no 24 h filter, no upsert, upsert without `greatest`, lookup error swallowed, lookup before owner check, empty-owner guard removed. `npm run typecheck` exit 0. `bash scripts/check-adr.sh origin/main` passed. `npm test` 191/195; the 4 failures are in `tests/drive.test.mjs`, which passes no `db`.
- Not verified: deployed JWT lifetime (library default 15m); real Postgres (PGlite only); CI.
- Next: add `tests/drive.test.mjs` to #34's Files list, apply the one-line fixture fix (195/195 locally), mark the PR ready.
- Problems seen (for the improver): a middleware change that touches every route can break test fixtures anywhere, so planner Files lists for `api.use('*')` changes should include tests that build env without `db` (`grep -L memoryDatabase tests/*.mjs` that call `api.request`).

## 2026-12-19 14:05 UTC | builder | issue #34 | done
- Did: committed the approved one-line fixture fix in `tests/drive.test.mjs:19` (stub `db`). ADR-0007 now states that the 24 h window assumes the access token lives well under 24 h, and that any token-lifetime change must revisit it (owner's 24 h sign-in decision is the session, not the token). No token or session settings changed.
- Verified (command and result): `npm test` 195 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` "ADR check passed". Branch already contained origin/main f70e332, no merge needed.
- Not verified: deployed JWT lifetime (library default 15m); real Postgres (PGlite only).
- Next: review PR #35; owner accepts ADR-0007.
- Problems seen (for the improver): none new.

## 2026-12-19 14:12 UTC | builder | issue #36 | done
- Did: `src/account.ts` revokes the user's sessions 24 h or older (`SIGN_IN_LIFETIME`) before minting a token (`sessionToken`); `tests/session-lifetime.test.mjs` (6 tests, fake auth client); ADR-0008 (proposed) with the client-only weakness, the device-clock caveat and the access-token dependency shared with ADR-0007.
- Verified (command and result): `npm test` 195 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed; mutation `>=` → `>` fails "a sign-in exactly 24 hours old is revoked" (actual 'jwt-a', expected ''). Client calls and BetterAuth defaults read in node_modules (file:line in the ADR).
- Not verified: live backend (no dev sign-in): `listSessions` returning `createdAt`, revoke-current leading to the sign-in page, real `exp - iat`, `amr` timestamps in the JWT.
- Next: review; owner answers the `amplify.jsonc` session key question on #36; privacy notice line via #20.
- Problems seen (for the improver): AGENTS.md §6 asks for an INTERVIEW.md rebuild when an ADR changes, but interview-explainer reads only accepted ADRs and the issue's file list excludes `docs/INTERVIEW.md`. Prettier defaults disagree with house style, so `prettier --check` fails on unchanged files on main.

## 2026-12-19 14:26 UTC | builder | issue #36 | done
- Did: addressed review 6424165182 on PR #38. Age is now measured against the token's server-set `iat`, not the device clock; re-mint only after a revoke. Tests now 11 (device clock a day fast/slow, no `iat`, undecodable token, lost revoke response, signed-out); the fake revoke awaits. ADR-0008: open-tab wording, idle-tab gap with follow-up, `SIGNED_OUT` wording.
- Verified (command and result): `npm test` 200 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed; mutations `await`→`void` (3 fail), `Date.now()` as now (5 fail), `>=`→`>` (3 fail), flag after await (1 fail).
- Not verified: live backend (list shape, `iat` on real tokens, revoke → sign-in page, `exp - iat`).
- Next: re-review; follow-up issue for `Store.poll` ignoring `ended`; owner answer on `amplify.jsonc` session key.
- Problems seen (for the improver): none new.

## 2026-12-19 14:30 UTC | builder | issue #34 | done
- Did: docs-only fixes from the PR #35 review: ADR-0007 records #25's exact `DELETE /api/account` exemption (retry after `auth_failed`), that `deleteAccount` never deletes `deleted_users` and #35 merges before #32, the corrected `/api/search` and `/api/drive` cost and failure text, and the token-lifetime paragraph moved into Context. Rewrote the PR body. No code changed.
- Verified (command and result): `npm test` 195 pass 0 fail; `bash scripts/check-adr.sh origin/main` "ADR check passed".
- Not verified: deployed JWT lifetime; real Postgres.
- Next: coordinator re-review; owner accepts ADR-0007.
- Problems seen (for the improver): the ADR promised a retry the middleware refuses; when a check sits in front of every route, the ADR should name which routes must stay reachable.

## 2026-12-19 15:56 UTC | builder | issue #70 | done
- Did: `appendTurns` stores a shared turn only as `You` (stamped), `manual: true`, or an exact-apart-from-ASCII-case team handle; skips the rest and returns `skipped`. Route answers 200 `{ saved, skipped }`. Guest sync posts `/draft` before `/turns`, and a refused draft no longer blocks turns. ADR-0012 (proposed). 5 new tests.
- Verified (command and result): `npm test` 200 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` "ADR check passed". 10 mutations each fail at least one test (list in the PR).
- Not verified: real Postgres (PGlite only); a real browser sync; CI at time of writing.
- Next: review; owner accepts ADR-0012, then rebuild `docs/INTERVIEW.md`; follow-up issues for other forgeable turn fields.
- Problems seen (for the improver): the issue said "order only" for `src/storage.ts`, but strict draft-first would let one refused draft (owner brief over 8000 chars, which the owner's own save allows) block all guest turns. Planners should check what can make the first request in a reordered pair fail.

## 2026-12-19 16:40 UTC | builder | issue #70 | done
- Did: PR #72 review fixes. Guest sync continues past `/draft` only on a 400 `RequestError`; network and 5xx errors requeue before the turns. Tests: 503 on `/draft` then retry keeps the new model's reply; `manual: 1` is skipped. ADR-0012: corrected "already the case before" (nothing was skipped before), added the stale owner save (saveDraft keeps the revision) as a known loss case with a follow-up.
- Verified (command and result): `npm test` 201 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` "ADR check passed". Breaks: no early rethrow, continue on any HTTP error, `manual == true`, strict draft-first, each fails one test.
- Not verified: real Postgres; real browser sync.
- Next: re-review; planner files follow-ups (S1 stale owner save, S2 brief limit, forgeable fields, reserved handles, importer stamp).
- Problems seen (for the improver): my first fix for a planned order change caught every error; when continuing past a failed request, name which errors repeat (4xx) and which pass (network, 5xx).

## 2026-12-19 14:36 UTC | builder | issue #36 | done
- Did: merged origin/main (PR #35, e7c1848) into PR #38; kept both sides' PROGRESS.md entries in time order and this branch's HANDOFF.md. ADR-0008 follow-up now says to confirm `iat` is present on a real token, since the cap depends on it (reviewer nit).
- Verified (command and result): `npm test` 206 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed.
- Not verified: live backend (list shape, `iat` on real tokens, revoke → sign-in page, `exp - iat`).
- Next: owner merge decision on PR #38; follow-up issue for `Store.poll` ignoring `ended`.
- Problems seen (for the improver): none new.

## 2026-12-19 14:40 UTC | builder | issue #24 | done
- Did: merged origin/main (#35's tombstone). `tests/account-deletion.test.mjs` leaves `deleted_users` out of the every-owner-table check and adds a test that `deleteAccount` keeps a tombstone written by `markDeleted`. `server/deletion.ts` comment: never add `deleted_users` to `owned` (ADR-0007). ADR-0004 points to ADR-0007 for the token window.
- Verified (command and result): `npm test` 207 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. Mutation: adding `'deleted_users'` to `owned` fails the new test (11 pass, 1 fail).
- Not verified: the auth admin permission on a deployed backend; the deployed JWT lifetime; backups.
- Next: coordinator re-review; `last_visit` goes in with whichever of #31 and #32 merges second.
- Problems seen (for the improver): none new.

## 2026-12-19 15:30 UTC | builder | issue #24 | done
- Did: owner-requested reviewer nits on PR #32. ADR-0004 now says the token window is closed once #25 ships, not today, and the "Not covered" list again has the token window and the collaborator `appendTurns` race (wording recovered from df8fff6). The tombstone test in `tests/account-deletion.test.mjs` also tombstones `bea` and checks it survives `ada`'s deletion.
- Verified (command and result): `npm test` 207/207 pass. `npm run typecheck` exit 0. Branch already contained origin/main (e7c1848), so no merge was needed.
- Not verified: CI on the new head; `docs/INTERVIEW.md` not rebuilt (ADR-0004 is still proposed and the file is outside #24's list).
- Next: owner merges #32.
- Problems seen (for the improver): none.

## 2026-12-19 10:21 UTC | reviewer | PR #13, #15, #16 (issues #8, #9) | done
- Did: independent review of #13 (planner docs), #15 (issue #9, limits API), #16 (issue #8, OpenRouter for everyone). Verdicts: #13 approve (`ready-for-owner`); #15 request changes (`changes-requested`): `server/api.ts:313` GET unlinks a key on OpenRouter 401, against api-and-data "GET never changes anything", low impact, clears with owner acceptance or dropping the unlink; #16 request changes (`changes-requested`): no privacy notice while OpenRouter and model providers become recipients for all users (UK/EU area A FAIL), clears with owner acceptance in the PR or a privacy-notice issue landing first. Reviews posted as COMMENT because GitHub rejects APPROVE/REQUEST_CHANGES on the owner's own PRs (HTTP 422).
- Verified (command and result): fresh detached worktrees; #15 `npm test` 189/189 pass, `npm run typecheck` exit 0; #16 `npm test` 186/186 pass, typecheck exit 0; CI gate success on all three heads. Mutation checks: each of 4 mutations to the #15 route and 2 to #16 made its tests fail. Contrast: dark `#a48bff` on `#151515` 6.71, old `#6846e9` 3.17.
- Not verified: live OpenRouter OAuth or `/api/v1/key`; running app; screen-reader announcement of the #16 disconnect notice; `TANDEM_KEY` in production (#10).
- Next: owner decides on the two blockers and ADR-0002/0003; follow-ups: dark `--accent` token in `src/theme.css`, `README.md:59` stale dev-gate text, privacy notice, rebuild `docs/INTERVIEW.md` after ADRs are accepted.
- Problems seen (for the improver): (1) agents' PRs are opened with the owner's account, so reviewer verdicts can only be COMMENT reviews plus labels; (2) #15 and #16 both add a root `HANDOFF.md` and all PRs append at the same place in `PROGRESS.md`, so every merge after the first conflicts; (3) no security skill in `skills.lock.json` is approved, so none ran; (4) reviewer has no issue or branch, so this entry needs its own PR.

## 2026-12-19 10:40 UTC | reviewer | PR #15 (issue #9) | done
- Did: re-review of PR #15 at fc71fd3 after the owner amended #9 (a 401 must leave the key in place). Verdict: approve. Posted as a COMMENT review, added `ready-for-owner`, and `changes-requested` was already gone. Blocker cleared: `server/api.ts:312-313` no longer unlinks, test 4 asserts the key stays, and ADR-0003 drops the cross-site-delete risk and explains why. Nits for the builder or owner: the PR body still says "401 unlinks", and `PROGRESS.md:26` on the branch says it was rebased, but the rebase was never pushed.
- Verified (command and result): fresh detached worktree, `npm ci` ok, `npm test` 189/189 pass, `npm run typecheck` exit 0. Test 4 against `server/api.ts` from 33422dc fails (actual undefined, expected 'key-work'). CI gate on fc71fd3 succeeded and tested the merge `12d1ac1` (fc71fd3 into 369e408): 189/189 pass. The diff does not overlap with #14's files, so being 2 commits behind is not a real risk.
- Not verified: live OpenRouter `/api/v1/key` and its rate limit. Branch protection settings: the API returns 403, because the private repo is not on GitHub Pro.
- Next: the owner edits the PR #15 body, decides about `needs-rebase` (force-push or merge as it is), and accepts ADR-0003, then rebuilds `docs/INTERVIEW.md`.
- Problems seen (for the improver): a builder that cannot force-push cannot clear `needs-rebase` on its own branch. Either allow `git push --force-with-lease` on `agent/*` branches the agent created, or switch to merging main into the branch. CI does not run `npm run typecheck`.

## 2026-12-19 10:45 UTC | planner | issue #23-#25 | done
- Did: The owner asked for an in-app delete-account button (#19 Q7). I mapped where a user's data lives and created three issues. #23 is an owner-decision: what happens to shared sessions and to the user's messages in others' sessions, and whether to confirm by typing or use a grace period. #24 is the server module server/deletion.ts plus tests and ADR 0004, blocked by #23. #25 is DELETE /api/account plus the Settings dialog, blocked by #24, #15 and #16. I linked them from #19, #20 and #23. No retention-job issue: the owner's retention answer is still unclear.
- Verified (command and result): migrations/ have 9 tandem tables, all keyed by owner, with no foreign keys. Collaborator identity sits in the turns body (server/sharing.ts:228). The sign-in user id is the JWT sub (server/identity.ts). User deletion API: createServerAdmin().deleteUser({userId}) in @aws-amplifygen3/auth-js 1.0.0 (npm pack; dist/server.d.mts:365-379), already in package-lock.json as a transitive dependency. Open PR file lists: #15, #16, #17, #22 (gh api pulls/N/files). #24's files overlap none of them.
- Not verified: whether the deployed server role has amplifygen3:Connect for auth admin calls; the JWT lifetime (left to #24's ADR). I could not run anything: node_modules is not installed in the main checkout.
- Next: owner answers #23, then label #24 agent-ready. #25 after #24, #15 and #16 merge. #25 and #21 both touch SettingsPage.tsx, so run them one after the other.
- Problems seen (for the improver): all routes live in server/api.ts, so any new endpoint waits on whichever PR holds that file. A per-area route module pattern would let backend issues run in parallel.

## 2026-12-19 10:58 UTC | planner | issue #28-#30 | done
- Did: The owner set retention to 3 months after the last visit (#19). Created #28 (agent-ready, lane:backend): record the last visit once a day in a new tandem.last_visit table, from server/runtime.ts. Created #29 (blocked by #28, #24 and #19 Q11): a sweep in server/retention.ts that reuses deleteAccount. Created #30 (blocked by #29; infra): a daily Lambda on EventBridge Scheduler via a SAM template, which the owner deploys. Asked the owner in #19 (Q11) whether to warn users before deletion: no warning, in-app notice, or email (no email sending exists). Commented on #20, #24 and #25 (#15 has merged, so #25 is now blocked only by #24 and #16).
- Verified (command and result): no last-visit or activity field exists. migrations/ has only sessions.updated, which changes on writes only. amplify.jsonc has no scheduler, and `aws amplifygen3 help` lists no schedule command. The documented scheduling path is Lambda + EventBridge ScheduleV2 in a SAM template (https://docs.aws.amazon.com/amplify/latest/userguide/backend-lambda-schedule.html, backend-lambda.html). Open PR file lists (#16, #17, #22, #26, #27) and the #24/#25 file lists do not overlap #28.
- Not verified: whether a Lambda can reach the private tandem schema through db-js (#30 must check). Whether the adapter-nodejs server stays alive after responses (the reason the in-process sweep was rejected).
- Next: builder on #28. Owner answers #23 and #19 Q11. Then #24, then #29, then #30 (the owner runs sam deploy).
- Problems seen (for the improver): none new.

## 2026-12-19 11:19 UTC | reviewer | PR #31 (issue #28) | done
- Did: independent review of PR #31 (last visit) at 4941b39. Verdict: request changes (`changes-requested`), posted as a COMMENT review: https://github.com/mustaphi-dev/tandem/pull/31#pullrequestreview-6423180468. Only blocker is compliance, same as #16: a new personal data item (last-visit date) with no privacy notice on main (UK/EU area A FAIL). It clears when draft PR #27 (already lists the date) merges first, or the owner accepts in writing. Code: no blockers. Agreed with the builder's three deviations (wider backfill, UTC backfill date, day-scoped Set). Non-blocking: no test for the "parallel first requests write once" claim; ADR-0005:75-76 understates the lost-write worst case; auth-only users never get a row (note for #29); #32 merge order may need `server/deletion.ts` added to #28's files.
- Verified (command and result): fresh detached worktree, `npm ci` ok, `npm test` 199/199, `npm run typecheck` exit 0, `bash scripts/check-adr.sh origin/main` passed, CI gate success on 4941b39. All six migrations applied on a throwaway PostgreSQL 18.4 (TZ America/Los_Angeles), last_visit as one query: 4 backfilled rows at the UTC date, RLS on. `recordVisit` through the real `pg` driver: insert, forward, backward ignored, 20 parallel calls correct. Mutations: forward-only guard removed, write awaited, local date (non-UTC TZ), `seen.clear()` removed: all caught; `seen.add` moved after the await: not caught.
- Not verified: Amplify Postgres version and a real deploy of the migration; Amplify instance lifecycle from a primary AWS source (only the aws-amplify skill references, which say instances are not frozen per request).
- Next: owner merges #27 first or accepts in #31; then re-review for approval. Whichever of #24/#28 merges second adds `last_visit` to deletion.
- Problems seen (for the improver): PR #31 got a `needs-rebase` label although its head already contains origin/main f70e332. The reviewer-log branch has no HANDOFF.md, so the merge took main's copy (keeping "the branch's copy" would have deleted it from main). No security skill is approved, so none ran.

## 2026-12-19 11:25 UTC | planner | issue #34 (+ amended #20, #25) | done
- Did: Follow-ups from the PR #32 review.
  - Created #34 (agent-ready, lane:backend): a tombstone table `tandem.deleted_users`, checked in the `api.use('*')` middleware, to close the post-deletion token window. I chose it over a second delayed `deleteAccount` run and over a per-request auth call; the options table is in the issue.
  - #25 is now blocked by #34. Added to #25: call `markDeleted` first, an empty-owner guard, an admin-call timeout, and dialog text on what deletion keeps.
  - Added "What deletion keeps" to #20: messages shown as 'Former member', backups, and an OpenRouter key Tandem cannot revoke.
  - Posted owner/ops checks on #19: the remove-user permission and 404 code on a preview, and backup retention (Q12).
- Verified (command and result):
  - Open PR file lists (#16, #22, #26, #27, #31, #32, #33) and agent-ready issues (#8, #20, #24, #28) do not include #34's files.
  - OpenRouter's delete-key endpoint needs a management key, and its docs don't mention a key deleting itself (https://openrouter.ai/docs/api/api-reference/api-keys/delete-an-api-key).
  - Merged origin/main (f70e332) into this branch without conflicts and kept every PROGRESS entry. The branch had no HANDOFF.md, so main's came in.
- Not verified: the real JWT lifetime (#34's ADR must find it); backup retention (owner, #19 Q12).
- Next: builder on #34. #25 waits on #24 (PR #32), #34 and #16.
- Problems seen (for the improver): none new.

## 2026-12-19 11:40 UTC | reviewer | issue #24 | done
- Did: Reviewed PR #32 (account deletion module) at df8fff6. Verdict: request changes. Labelled `changes-requested`. Review: https://github.com/mustaphi-dev/tandem/pull/32#pullrequestreview-6423198946
- Verified (command and result): `npm ci && npm test` gave 198 passed, 0 failed. `tsc --noEmit` exit 0. `check-adr.sh` passed. `npm audit --omit=dev` shows 1 moderate in @hono/node-server, already on main. CI gate passed. 5 mutations, each caught by the tests. With #31's last_visit migration added: the every-table test fails as designed, and 4 more fail on `dump()` ORDER BY 2,3.
- Not verified: deployed auth admin route and permission, 404 body shape, JWT lifetime, backup retention, GDPR Art 17/19 at eur-lex (empty page).
- Next: Builder makes `server/deletion.ts:44` count only `404 + USER_NOT_FOUND` as already deleted, adds a test, and fixes `dump()` ORDER BY. Whichever of #31/#32 merges second adds `last_visit` to `owned`. Planner files follow-ups: token window (must land before #25 ships), preview check of auth admin, backup retention, and privacy notice/dialog wording.
- Problems seen (for the improver): PR #32 carries a `needs-rebase` label, but it is 0 commits behind main and merges cleanly.

## 2026-12-19 12:05 UTC | reviewer | issue #24 | done
- Did: Re-reviewed PR #32 at f0238e7. Verdict: approve. Labelled `ready-for-owner`. Review: https://github.com/mustaphi-dev/tandem/pull/32#pullrequestreview-6423236198
- Verified (command and result): `npm ci && npm test` gave 200 passed, 0 failed. typecheck exit 0. `check-adr.sh` passed. CI gate passed. The new tests fail against df8fff6's deletion.ts (2 failures). Removing the guard fails 1 test, and removing the USER_NOT_FOUND condition fails 1 test. With #31's last_visit migration added, only the every-table test fails ("no seed row for ada in last_visit").
- Not verified: deployed auth admin route and permission, the real 404 body, backup retention. These gate #25, not #24.
- Next: Owner merges #31 and #32 in either order. Whichever merges second adds `last_visit` to `owned`. #25 waits on #34 and on a preview check of auth admin.
- Problems seen (for the improver): the builder removed the `changes-requested` label itself; that is the reviewer's call.

## 2026-12-19 14:07 UTC | planner | issue #36 | done
- Did: turned the owner decision "sign-ins should last for a day" into #36 (agent-ready, lane:frontend). Approach: before each token fetch, `src/account.ts` revokes sessions 24 h or older, using `listSessions` and `revokeSession`. It also adds tests/session-lifetime.test.mjs and ADR-0008. Asked on #20 for one privacy-notice sentence, to be added only once #36 ships.
- Verified (command and result): the default session lifetime is 7 days, sliding with `updateAge` of 1 day (`node_modules/@aws-amplifygen3/auth-js/node_modules/better-auth/dist/context/create-context.mjs:147-149`, BetterAuth 1.7.7 in auth-js 1.0.0). `listSessions` returns `createdAt`/`token` and `revokeSession` exists (`auth-js dist/main/BackendAuthClient.d.ts:481-500`). Checked open PR files with `gh api repos/mustaphi-dev/tandem/pulls/N/files` for #16 #17 #22 #26 #27 #31 #32 #33 #35: none touch src/account.ts or the new files.
- Not verified: whether `amplify.jsonc` `backend.auth` accepts a `session` key. The installed docs and docs.amplify.aws do not name one; the question for the owner is in #36. Also not verified: whether the hosted backend uses BetterAuth's defaults unchanged (a classmethod.jp blog also reports 7 days), and the real access-token `exp - iat`.
- Next: builder on #36. The owner answers the `amplify.jsonc` session-key question. If PR #27 merges first, file the privacy sentence as a follow-up.
- Problems seen (for the improver): the main checkout has no node_modules, so library facts had to be read from another worktree (wt-34).

## 2026-12-19 14:15 UTC | reviewer | issue #34 (PR #35) | done
- Did: Reviewed PR #35 at c3e92b8. Verdict: changes requested (review 6424132544, event=COMMENT). Label `changes-requested`. Blocking: (1) ADR-0007:70-82 says the user can retry #25 after `auth_failed`, but the middleware (server/api.ts:73) refuses every route, including a future `DELETE /api/account`, for 24 h; #25's Done when can't all be met; (2) the PR description is stale (still says Draft, 191/195, CI will fail, verdicts REQUEST CHANGES/FAIL). Should fix: merge order with #32 (merge #35 first; #32 must exclude `deleted_users` from its owner-table test, never add it to `owned`), and ADR-0007:93-95 and :109-110 cost and failure claims that are wrong for /search and /drive.
- Verified (command and result): `npm ci && npm test` 195/195; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed; mutation (check removed) → 4 tombstone tests fail; scratch PGlite tests: 24 h boundary strict, `greatest` both ways, empty owner refused, RLS on; stub DELETE /api/account retry after markDeleted → 401, handler not reached; trial merge with origin/agent/24-account-deletion → "no seed row for ada in deleted_users".
- Not verified: real Postgres (PGlite only); deployed JWT exp - iat; GDPR text on eur-lex (fetch returned an empty page).
- Next: builder on #34 updates ADR-0007 (retry path, #32 follow-up, cost text) and the PR body; owner/planner picks the retry design and amends #25.
- Problems seen (for the improver): builders pasted senior-review/unslop once and did not re-run them after later commits, so the PR body went stale. overlap-notify adds `needs-rebase` for PROGRESS.md/HANDOFF.md overlaps even when the branch already contains origin/main.

## 2026-12-19 14:23 UTC | reviewer | issue #34 (PR #35) | done
- Did: Re-reviewed PR #35 at 3b1cfe0. Verdict: approve (review 6424166201, event=COMMENT). Swapped `changes-requested` for `ready-for-owner`. All 5 findings from review 6424132544 are resolved in ADR-0007 (exact `DELETE /api/account` exemption owned by #25 at :68-73; `deleteAccount` must never delete `deleted_users` and #35 merges before #32 at :75-76 and :133-136; /search and /drive cost text at :106-109 and :123-126; token paragraph moved to Context at :36-39) and in the PR body.
- Verified (command and result): `git diff c3e92b8 3b1cfe0` touches only the ADR, HANDOFF.md and PROGRESS.md (0 code lines); `npm test` 195/195; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed; CI gate and notify succeeded on 3b1cfe0.
- Not verified: real Postgres; deployed JWT exp - iat; the exemption itself (it ships with #25).
- Next: owner accepts ADR-0007 and merges #35, then #32 rebases with the test follow-up. #25 adds the exact exemption; its handler must write nothing except markDeleted and the deletes.
- Problems seen (for the improver): none new.

## 2026-12-19 14:23 UTC | reviewer | issue #36 | done
- Did: reviewed PR #38 at 45794e9 (sign-ins last one day). Posted COMMENT review "Verdict: changes requested" (review 6424165182) and added the label `changes-requested`. Blocking: `src/account.ts:41` compares against the device clock, so a clock running a day or more fast locks the user out for good. Fix: use the JWT `iat` (server time) as now. Should fix: ADR-0008:85-87 overstates how an open tab signs out. Nits: the fake revoke in the tests lets a dropped `await` pass; ADR-0008 SIGNED_OUT wording.
- Verified (command and result): `npm ci` exit 0; `npm test` 195/195 pass; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` "ADR check passed". Mutations: `if (false)` 2 tests fail; rethrow in catch 1 fails; `await`→`void` on revoke 0 fail (survives). Ran a sketch of the server-clock fix against a fake: fresh kept true, day-old ended true. API shapes and createdAt normalisation checked in node_modules (auth-js types.d.mts:282-312, helpers.mjs:2402, BackendAuthClient.mjs:2786).
- Not verified: live backend (list-sessions from the hosted service, revoke-current leading to the sign-in page, real exp - iat). No dev sign-in.
- Next: builder fixes the blocking item and the ADR wording on #38; reviewer re-checks.
- Problems seen (for the improver): the `needs-rebase` label and bot comments fire when a non-main branch (`agent/reviewer-log-35`) touches PROGRESS.md. #38 already contains origin/main.

## 2026-12-19 14:29 UTC | planner | issue #42, #43 | done
- Did: Owner asked to keep track of deletions for fraud investigation and approved the shape. Created #42 (`blocked`, `lane:backend`; blocked by PR #32): `deleteAccount` writes one `tandem.deletion_records` row in the same transaction as the deletes. The row holds an HMAC-SHA256 email hash (`TANDEM_EMAIL_HASH_KEY`), `signed_up` from `admin.getUser`, the deletion date, and usage totals. It is kept 12 months, and the purge is called from #29's sweep. `tandem.holds` (keyed by email hash) is set and cleared by the owner with SQL; `skipHeld` pauses the sweep. Also ADR-0009 and a migration. Created #43 (`owner-decision`): flag or limit returning emails at sign-up. should-we-build-this verdict: NEEDS EVIDENCE. Commented on #19 (Q13-Q16: key setup, choices to confirm, `getUser` and `db query` checks), #20 (notice sentence and a separate right-to-object statement), #25 (dialog line if #42 merges first), #29 (now blocked by #42, Done when additions) and #30 (the Lambda needs the key).
- Verified (command and result): `gh api repos/mustaphi-dev/tandem/pulls/N/files` for open PRs #16, #17, #22, #26, #27, #31, #32, #33, #35, #37, #38, #39. #42's files overlap only #32 (`server/deletion.ts`, `tests/account-deletion.test.mjs`), hence `blocked`. `ServerAdmin.getUser` returns `email` and `createdAt` (`@aws-amplifygen3/auth-js` 1.0.0 `dist/server.d.mts:215-230,338`). Sign-up is client-only (`src/components/AuthPage.tsx:85`), and no server sign-up hook is documented. `aws amplifygen3 var set help` (`--secret` reads stdin; scope ALL/BACKEND) and `aws amplifygen3 db query help` exist. Read GDPR recitals 26 and 47, Arts 13, 17 and 21 (gdpr-info.eu), ICO LIA guidance, and Google's retention page.
- Not verified: CCPA §1798.105(d) wording (leginfo returned 403). Whether the access token carries `email`. Whether `db query` can write to the RLS-locked `tandem` schema in production. Whether the server role may call `get-user`.
- Next: merge #35, then #32. Then a builder on #42, then #29, then #30. The owner answers #19 Q13-Q16 and #43.
- Problems seen (for the improver): planner step 5 asks for a spec in `docs/specs/` before build issues. As with #34 and #36, the design went in the issue body instead, because the owner had already approved the shape. Chains of "whichever merges second adds X" keep coming up. This run used an explicit blocker (#29 blocked by #42) instead.

## 2026-12-19 14:34 UTC | reviewer | issue #36 | done
- Did: re-reviewed PR #38 at 9400517. My findings 1-4 are fixed (age now uses the server-set JWT iat; ADR wording; the fake revoke awaits; SIGNED_OUT wording). Posted COMMENT review "Verdict: approve" (review 6424213547). Swapped `changes-requested` for `ready-for-owner`. The `needs-rebase` label is valid: #35 merged and HANDOFF.md/PROGRESS.md conflict.
- Verified (command and result): `npm test` 200/200; `npm run typecheck` exit 0; `check-adr.sh` passed. Scratch merge with origin/main (e7c1848), keeping main's log files: `npm test` 206/206, tsc exit 0. Breaks: await→void fails 3 tests; Date.now() as now fails 5; no re-mint fails 3; >= to > fails 3.
- Not verified: live backend (list-sessions shape, iat on real tokens, revoke leading to the sign-in page, exp - iat). No dev sign-in.
- Next: builder rebases #38 (log files only). Nit: ADR-0008:134 should make the preview check confirm iat is present. Owner runs the preview checks.
- Problems seen (for the improver): none new.

## 2026-12-19 14:36 UTC | planner | issue #45-#49 | done
- Did: owner report (Search showed GTA/Call of Duty links; title "Most trending ADEs out there for") and PR #38 review finding 2. Ran should-we-build-this (BUILD SMALL TEST), ui-research (help pages only), system-design and trusted-stack for search: `docs/research/2026-12-19-web-search.md`, specs `docs/specs/0003-live-web-search.md` and `0004-session-titles.md`. Created #45 (owner-decision: search provider and who pays; recommends AWS AgentCore Web Search, 5,000 free a month then $7/1,000), #46 (agent-ready, lane:backend: drop unrelated Wikipedia links), #47 (blocked by #45, #46: live web search for every model), #48 (agent-ready, lane:frontend: model-written session title after the first reply, never over a user rename), #49 (blocked by #36/PR #38 and #48: idle tab goes to sign-in on `ended`). Commented on #20 (privacy notice recipients) and #36.
- Verified (command and result): reproduced the owner's four links with curl on the same Wikipedia URL `server/search.ts` builds. Bedrock Web Search supports only GPT-5.4+ and Ergo-1.0 and Nova grounding only Nova (AWS docs), so the included GPT-OSS/DeepSeek/Mistral models cannot search by themselves. Prices from AWS's price file `bedrock.json` (us-east-1: Web Search 0.012/call, Nova 2 Lite grounding 0.03/request), AgentCore pricing page, OpenRouter, Brave, Exa and Tavily pricing pages. `npm pack @aws-sdk/client-bedrock-agentcore@3.1194.0` contains `InvokeWebSearchCommand`. Files of every open PR checked with `gh api .../pulls/N/files`: #46 and #48 overlap none, and not each other.
- Not verified: AgentCore Web Search result quality (no AWS call made); whether `aws amplifygen3 integration connect bedrock` grants `bedrock-agentcore:InvokeWebSearch` (assumed not); DuckDuckGo API terms (secondhand only); no product screens or user reviews read for ui-research.
- Next: builders on #46 and #48 in parallel. Owner answers #45; then #47 after #46 merges. #49 after PR #38 and #48 merge.
- Problems seen (for the improver): planner-log branches have no place for HANDOFF.md (same as the 10:00 entry). Spec and ADR numbers are reserved only in issue text, so parallel planners can collide; this run took spec 0003/0004 and ADR 0010 to stay clear of #42's 0009.

## 2026-12-19 14:50 UTC | reviewer | issue #24 | done
- Did: re-reviewed PR #32 at a34cf59 (the follow-up since f0238e7, after #35 merged). Verdict: approve (review 6424279741, event COMMENT). Label `ready-for-owner` set. 0 blocking, 2 non-blocking: ADR-0004:63,70 says "closed" before #25 exists, and the line-69 collaborator race is not covered by the tombstone; the new tombstone test checks only the deleted user's own row.
- Verified (command and result): ci-gate run 50499851639 passed. Merge 77cb176: `git diff --stat e7c1848 77cb176` shows only the branch's own files, and PROGRESS.md lost no line (`comm -23` empty; 4+2+3=9 entries). Fresh worktree at a34cf59: `npm ci` ok; `npm test` 207/207; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. Mutations: `deleted_users` added to `owned`, 11 pass 1 fail; an unconditioned delete of `deleted_users`, 11 pass 1 fail; a delete of other owners' tombstones, 12/12 pass (not caught, and not a regression). Before the test fix (77cb176) the suite fails: "no seed row for ada in deleted_users".
- Not verified: the auth admin permission and the JWT lifetime on a deployed backend (unchanged from f0238e7).
- Next: owner decides on #32. Whichever of #31 and #32 merges second adds `last_visit` to `owned`. #42 starts after #32 merges.
- Problems seen (for the improver): overlap-notify re-added `needs-rebase` to #32 at 14:46 because `agent/46-search-relevance` touched HANDOFF.md/PROGRESS.md, though main has not moved (e7c1848 is an ancestor of a34cf59). Overlaps on the shared log files alone produce false `needs-rebase` labels.

## 2026-12-19 14:58 UTC | reviewer | issue #46 (PR #51) | done
- Did: reviewed PR #51 at e098917 against #46. Verdict: approve. Posted as a COMMENT review (6424338417) and labelled `ready-for-owner`. 0 blocking items, 2 should-fix items, 2 follow-up issues recommended.
- Verified (command and result): fresh detached worktree; `npm ci` ok; `npm test` 198/198 pass; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. Reviewer break R2 (`.some` changed to `.every` at core/search.ts:71) made 2 tests fail. R1 (stop words counted as keywords at :70) failed no test, but it behaves the same as the original in production, because the server passes the cleaned query. Fuzzed 200k strings: searchQuery never throws, is idempotent, and never sends an empty query to Wikipedia. Live curl to en.wikipedia: names, places, one-word queries and multi-word typos keep their links. A typo in the only keyword ("Shakespere") and Turkish İ lose good links.
- Not verified: the deployed app end to end.
- Next: the owner decides on merge. Recommended follow-ups: a toast for short or empty queries (src/store.ts:575, which also covers "what is AI?"); decoding HTML entities in snippets.
- Problems seen (for the improver): every branch rewrites the root HANDOFF.md (this PR replaced #34's handoff that was on main), so each merge overwrites the last one and sets off `needs-rebase` warnings. Wikipedia returned a plain-text rate-limit page while I probed it, so reviewers should space out their curl spot checks.

## 2026-12-19 15:03 UTC | planner | issue #55-#56 | done
- Did: filed two follow-ups from the PR #51 review (#46), both labelled `blocked`. #55 (lane:frontend when unblocked; `src/store.ts` `begin` search block, plus new `tests/search-short-query.test.mjs`): use the server's limit on the client (`query.length >= 2`, matching `server/search.ts:6`), and show the existing "No sources matched this message." toast when Search is on but the query is shorter. Blocked by #46/PR #51 and #48/PR #53. #56 (lane:backend when unblocked; `core/search.ts` `wikiResults`, `tests/search.test.mjs`): decode `&quot; &#039; &#39; &apos; &amp;` once, in `wikiResults`, never in `safeSources`, and leave `&lt; &gt;` alone. Blocked by #46/PR #51. Commented on #47 (now also blocked by #56) and on PR #51.
- Verified (command and result): checked the files of every open PR with `gh api repos/mustaphi-dev/tandem/pulls/N/files` (#16 #17 #22 #26 #27 #31 #32 #33 #37 #38 #39 #40 #44 #50 #51 #52 #53 #54). `src/store.ts` is only in PR #53. `core/search.ts` and `tests/search.test.mjs` are only in PR #51. Live Wikipedia probes (same URL as `server/search.ts`): `ai` gives "Artificial intelligence", "Ai", ".ai" and "Claude (AI)"; `go` gives "Go" and 3 more. Snippets contain `&#039;`, `&quot;`, `&amp;`, `&lt;` and `&gt;`. `git grep` shows `safeSources` runs at `core/search.ts` (wikiResults), `src/search.ts:8`, `core/prompt.ts:37` and `Transcript.tsx:19`, so decoding there would decode twice.
- Not verified: no code was run against PR #51's title filter for `ai` and `go`; the kept titles were worked out by reading `core/search.ts:69-71`.
- Next: when PR #51 merges, label #56 `agent-ready` + `lane:backend`. When PR #51 and PR #53 have both merged, label #55 `agent-ready` + `lane:frontend`, unless #49 is `agent-ready` by then, since both edit `src/store.ts`.
- Problems seen (for the improver): the PR #51 review has two should-fix items (typos via `searchinfo.suggestion`; diacritics and the dotted İ) with no owner of record. Not filed, as the task did not ask for them.

## 2026-12-19 15:09 UTC | reviewer | issue #46 (PR #51 re-check) | done
- Did: re-checked `git diff e098917 5cc4507` (spelling suggestion, NFKD folding, new tests). Verdict: approve. Posted as a COMMENT review (6424390807); `ready-for-owner` kept. 0 blocking items, 1 should-fix.
- Verified (command and result): CI on 5cc4507 green; `npm test` 202/202 pass; typecheck exit 0; ADR check passed. Breaks R1-R4 (stop words as keywords, every instead of some, suggestion ignored, marks kept) each failed a test. R5 (suggestion words not passed through searchQuery) failed no test; low impact. Probes: the suggestion never becomes a link (only search items reach safeSources), and the owner's case with "trentino aces developers" gives []. Fuzzed NFKD folding with 200k strings: 0 throws.
- Not verified: the deployed app end to end.
- Next: owner merge decision. Should-fix: `key()` (core/search.ts:63) can return '' for "ś", "ſ" or a lone combining mark, and then any title with a standalone "s" (any possessive) matches; drop empty keys.
- Problems seen (for the improver): I gave two line numbers in the review that were 1 off and corrected them in a comment. Reviewers should take line numbers from `cat -n` of the head, not from the diff.

## 2026-12-19 15:09 UTC | reviewer | issue #48 (PR #53) | done
- Did: reviewed PR #53 (session titles) at 03f0c4b. Verdict: changes requested, 1 blocking item. The "is saved" test at `tests/session-title.test.mjs:121-132` passes with the save at `src/store.ts:627` removed, because the writer's 350 ms debounce keeps the reply's queued save holding the session. Should fix: no test for format-character stripping; the 60-character cut can split an emoji; a multi-line `<think>` block gives the title "think". Labelled `changes-requested`. Review: https://github.com/mustaphi-dev/tandem/pull/53#pullrequestreview-6424392824
- Verified (command and result): `npm ci && npm test` 213/213; `npx tsc --noEmit` exit 0; `bash scripts/check-adr.sh origin/main` passed; CI gate success. Breaks: save removed gives 18 pass 0 fail; `\p{Cf}` removed gives 18 pass 0 fail; a stronger save test passes on 03f0c4b and fails with the save removed (18 pass 1 fail). Ran hostile `cleanTitle` inputs (injection, RTL, zero-width, long, newlines, HTML, Markdown links). OpenRouter `:free` limits fetched from openrouter.ai/docs/api/reference/limits.
- Not verified: a real model title for the ADE question (no provider); two real tabs (traced in code only); whether any model streams `<think>` in content.
- Next: builder fixes the save test; planner or owner decides on a product-wide AI Act ADR (`eu-law.md:70`; `docs/decisions/` is outside #48's Files); #55 rebases after #53 (adjacent hunk in `begin`).
- Problems seen (for the improver): `eu-law.md:70` requires an AI Act ADR for every AI feature, but `check-adr.sh` and planner issues do not enforce it, and the skill makes only areas A to C blocking. CI does not run `npm run typecheck`.

## 2026-12-19 15:18 UTC | planner | issue #59-#61 | done
- Did: ran eu-compliance area G on the whole product (PR #53 review "ADR question"). Created #59 (agent-ready, lane:docs: product-wide ADR `docs/decisions/0011-ai-act-classification.md`; Tandem is a provider of an interactive and generative system built on others' general-purpose models), #60 (agent-ready, lane:frontend: visible, accessible "AI" label on every model reply, plus a prompt line to admit being AI when asked; Art 50(1)/(5)), and #61 (owner-decision: how to meet the Art 50(2) machine-readable marking duty). Commented on PR #53 and #48 (not blocked; titles are short text outside 50(2)), and on #47 (`core/prompt.ts` overlap with #60).
- Verified (command and result): Commission Art 50 guidelines C(2026) 7702 (5 Nov 2026), Code of Practice (10 June 2026) and Omnibus PE-CONS 30/1/26 REV 1 were downloaded and read via PDFKit (new Art 111(4): marking deadline 2 Dec 2026; Art 4 reworded). Bedrock watermark table: none of the 10 verified included models watermark text. ADR numbers 0002-0010 are taken or reserved (`gh api` issue and PR bodies, `git ls-tree` on every origin branch), so 0011 is free. Overlap check: open PR files via `gh api repos/mustaphi-dev/tandem/pulls/N/files` for all 20 open PRs; #59 and #60 overlap none of them, nor each other.
- Not verified: the AI Act and Omnibus on EUR-Lex (bot check, HTTP 202 with an empty body). Art 50 text came from artificialintelligenceact.eu and the Commission documents. The OJ publication of 2026/1744 comes from a search listing only. Whether OpenRouter passes model watermarks through. Whether Tandem was on the EU market before 2 Aug 2026 (moot now that 2 Dec has passed).
- Next: builders on #59 and #60 in parallel; owner answers #61; #47 waits for #60 on `core/prompt.ts`.
- Problems seen (for the improver): `.claude/skills/eu-compliance/references/eu-law.md` G rows are stale. Line 66 says marking was "proposed" to move to 2 Dec 2026; the final Omnibus confirms it (new Art 111(4)). Line 67 is "not re-verified". The final Art 50 guidelines C(2026) 7702 and the Code of Practice are not cited. The new Art 5(1)(ba)/(bb) prohibitions are missing. The planner cannot edit it. Also, EUR-Lex blocks automated fetches, so "check the primary source" needs a fallback (Council PE-CONS PDFs and Commission newsroom PDFs worked).

## 2026-12-19 15:25 UTC | reviewer | issue #48 (PR #53, re-review) | done
- Did: re-reviewed PR #53 at e4def18. All 8 first-review items are fixed and tested. New blocking item: the grapheme cut (`src/title.ts:48-53`) dropped the 60-unit bound, so a zalgo reply gives a 5,010-unit title (the server does not check metadata size, `server/database.ts:37`). Fix: a 120-unit cap after the cut, tested locally and reverted. Verdict: changes requested, 1 blocking. Removed `needs-rebase` (the branch contains origin/main) and kept `changes-requested`. Review: https://github.com/mustaphi-dev/tandem/pull/53#pullrequestreview-6424489486
- Verified (command and result): `npm test` 216/216; `npx tsc --noEmit` exit 0; `check-adr` passed. Breaks: save removed gives 20 pass 1 fail; the unclosed-think case gives 20/1; the tag strip deleted gives 20/1. Hostile inputs: no output contains `<` or `>`, and empty output falls back.
- Not verified: a real model title; whether every place that shows the title clips overflow.
- Next: builder adds the length cap and one test; AI Act ADR in #59.
- Problems seen (for the improver): a `sed "${n}d"` with an empty `n` deletes the whole file. Guard line-number breaks with `[ -n "$n" ]`.

## 2026-12-19 15:34 UTC | reviewer | issue #48 (PR #53, re-check) | done
- Did: re-checked PR #53 at 2c676a6 (`git diff e4def18 2c676a6`). The 120-unit cap (`src/title.ts:55`) and its test fix the blocking item. Verdict: approve. Labels: `ready-for-owner`; removed `changes-requested` and `needs-rebase` (the branch contains origin/main). Review: https://github.com/mustaphi-dev/tandem/pull/53#pullrequestreview-6424557227
- Verified (command and result): `npm test` 217/217; both zalgo inputs give `''`; deleting the cap gives 21 pass, 1 fail in `tests/session-title.test.mjs`.
- Not verified: a real model title for the owner's ADE question.
- Next: owner review of #53; AI Act ADR in #59; #55 rebases after #53 merges.
- Problems seen (for the improver): none new.

## 2026-12-19 15:35 UTC | reviewer | issue #60 (PR #63) | done
- Did: reviewed PR #63 at a336cca (AI label on model and streaming replies, prompt sentence in `instruction.reply`). Ran senior-review, unslop-checklist, design-system, UK/EU/US compliance. Verdict: approve, 0 blocking, 2 should-fix (test checks the label sits beside the handle only on a reply with no role chip; no separator before the sr-only "AI model"). Posted as a COMMENT review (https://github.com/mustaphi-dev/tandem/pull/63#pullrequestreview-6424563997). Labels on #63: added `ready-for-owner`; removed `needs-rebase` (branch contains origin/main e7c1848).
- Verified (command and result): `npm ci` exit 0; `npm test` 199/199 pass; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed; CI gate success. Contrast recomputed from tokens: light ink/paper 16.17, muted/bg 4.53; dark ink/paper 16.31, muted/paper 7.24. My mutation R2 (label on guest messages) was caught. R1 (badge moved after the role chip) survived. `LiveReply` getServerSnapshot is unused in the browser (`createRoot`, src/main.tsx:353).
- Not verified: real screen reader; models obeying the prompt line; running app.
- Next: owner merges #63 or asks for the two small fixes. Follow-up issues worth creating: visible AI label on synthesis drafts, draft history and disagreements (DraftPanel.tsx, Dialogs.tsx, Review.tsx; tag "Synthesis · @handle" has no "AI"); `.live-badge` raw #146f5b is 3.00:1 on dark; optional hardening of `appendTurns` so a member cannot post a non-'You' author that is not a team handle.
- Problems seen (for the improver): overlap-notify still posts a "rebase" comment on every PR for HANDOFF.md/PROGRESS.md changes, and it adds needs-rebase even when the branch already contains origin/main.

## 2026-12-19 15:41 UTC | reviewer | issue #59 (PR #64) | done
- Did: reviewed ADR-0011 (EU AI Act classification) at 1908fcd. Re-fetched G1, G2, G3, G4, G6 with curl and checked every quote and every code reference. Verdict changes requested, 3 blocking: ADR:79 says the label gap "is fixed" while #60/PR #63 is open; ADR:163-166 Grok "needs a different Bedrock API" is inferred from G4's silence (Converse `additionalModelRequestFields` exists in the SDK, untested); ADR:198-201 uses the first commit as market-date evidence, but 20c54df imports a finished app (46 files), and "apply now" contradicts "from the day it goes live". 5 should-fix items (titles vs para (92), para (148) overclaim, para (40) vs PR #63 prompt, Simulated turns badged by PR #63, para (10) cited for GPAI). Labels: changes-requested added; needs-rebase removed (branch contains origin/main).
- Verified (command and result): `bash scripts/check-adr.sh origin/main` passed; `npm test` 195 pass 0 fail (detached worktree at 1908fcd); CI gate and notify success; `git merge-base --is-ancestor origin/main 1908fcd` true.
- Not verified: official AI Act text (EUR-Lex), California statute, OpenRouter docs search (not repeated), Grok watermark over Converse (no Bedrock call).
- Next: builder fixes items 1-3 on PR #64; owner answers when Tandem was first available in the EU and whether it is live.
- Problems seen (for the improver): agent PRs open under the owner's account, so APPROVE/REQUEST_CHANGES return 422 and verdicts go in COMMENT reviews; eu-law.md G rows still stale.

## 2026-12-19 15:48 UTC | reviewer | issue #59 (PR #64) | done
- Did: re-reviewed ADR-0011 at d33044a. All 3 blocking items fixed: line 80 says none of 50(1)/(2)/(5) is met on main; the Grok route through Converse is now "undocumented and untested", with a test; the market date relies on the owner's #19 answer (quote matches comment 7865508632) and says the duties must be met before launch. The 5 should-fix items are addressed. One nit: 50(5) is "met once PR #63 merges" only for its 50(1) part. Verdict approve (COMMENT review). Labels: changes-requested and needs-rebase removed, ready-for-owner added.
- Verified (command and result): `bash scripts/check-adr.sh origin/main` passed at d33044a; CI gate and notify success; `git merge-base --is-ancestor origin/main d33044a` true; SDK option key `amazonBedrock` at dist/index.js:2028-2033.
- Not verified: whether the production Amplify deployment is public (owner question in the ADR); npm test not re-run (docs-only diff since the 195/195 run).
- Next: owner accepts ADR-0011 and answers #61; rebuild INTERVIEW.md after acceptance.
- Problems seen (for the improver): none new.

## 2026-12-19 16:00 UTC | planner | issue #67-#70 | done
- Did: follow-ups from the PR #63 review (#60). Created #67 (AI label on synthesis drafts, history, disagreements; blocked by #60/PR #63), #68 ("AI" in Markdown export; own issue blocked by #61, since #61 option B and Q3 change the same functions), #69 (`.live-badge` dark contrast via a token; blocked by #60/PR #63, `src/team.css`), #70 (shared-turn author allow-list in `appendTurns`, ADR 0012; agent-ready, lane:backend). Commented on #59, #60, #61.
- Verified (command and result): files of every open PR via `gh api repos/mustaphi-dev/tandem/pulls/N/files` (#16-#66); #70's files (server/sharing.ts, server/api.ts turns route, src/storage.ts, tests/sharing.test.mjs, ADR 0012) are in no open PR and no agent-ready issue; `server/api.ts` is also in blocked #25 and #47. ADR 0012 is free (`git ls-tree` on every `origin/*` branch). Client author values traced on e7c1848: `src/store.ts:550-560`, `core/runner.ts:35-37`, `src/imports/session.js:60-64`; guest sync posts /turns before /draft (`src/storage.ts:260-265`) and requeues on error (`:273-276`).
- Not verified: whether the owner's own turns in a shared session go through `appendTurns` (left to the #70 builder as a first step); whether guests can import into a shared session in the UI (no guard found in `importChat`, `src/store.ts:409-433`).
- Next: #70 can start now. #67 and #69 after PR #63 merges (they do not overlap each other). #68 after the owner answers #61.
- Problems seen (for the improver): planner issue creation with `gh api -f labels[]=...` passed through a shell variable lost the labels silently; labels were added afterwards via the labels endpoint.

## 2026-12-19 16:10 UTC | reviewer | issue #70 (PR #72) | done
- Did: reviewed PR #72 at 4ecf7de (shared turn allow-list, ADR-0012). Verdict: changes requested, 1 blocking. The `.catch` on `/draft` (src/storage.ts:263) also swallows transient 5xx and network errors, so in an add-and-ask sync the reply is skipped and never re-sent. Fix: continue only on a 400. Should fix: the ADR leaves out the owner stale-save race that drops a guest-added model (saveDraft does not bump revision); brief limit mismatch as a follow-up. The allow-list held against every bypass probe. Label changes-requested on #72.
- Verified (command and result): `npm ci`, `npm test` 200/200, `npm run typecheck` exit 0, `bash scripts/check-adr.sh origin/main` passed, CI gate and notify success. 6 deliberate breaks: 5 caught, `manual == true` not caught (nit). Probes: transient 503 on /draft -> stored [t1, ask], reply lost; owner stale PUT -> guest reply skipped:1. The deletion SQL in the test matches server/deletion.ts:43 on a34cf59.
- Not verified: real Postgres (PGlite only); a real browser; AI Act Art 50 final text (not re-read on eur-lex).
- Next: builder fixes Blocking 1 and updates the ADR; re-review. Planner: follow-up issues for the other free turn fields, server-reserved handles, importer stamp on manual turns, the owner/guest team lost update, and the brief limit mismatch.
- Problems seen (for the improver): agent PRs are opened under the owner's account, so reviews must use event=COMMENT with a "Verdict:" first line. prompts/reviewer.md still says "Approve" / "Request changes".

## 2026-12-19 16:19 UTC | planner | issue #74-#77 | done
- Did: Filed the follow-ups from the PR #72 review (6424772599), all labelled `blocked` by #70:
  - #74: server refuses the client's reserved handles;
  - #75: brief limit mismatch, also blocked by #74 (both edit `server/api.ts`);
  - #76: importer stamped as `by`/`byId` on `manual` turns, `by`/`byId` dropped on other turns. The other turn fields (`live`, `role`, `request`, `error`, `takeaway`) were folded in and left unchanged, with reasons;
  - #77: the owner's stale save overwrites a guest's team, so that model's replies are lost (ADR-0013).
  Commented on #70 and #67 (#76 shares `Dialogs.tsx` with #67).
- Verified (command and result):
  - Files of every open PR via `gh api repos/mustaphi-dev/tandem/pulls/N/files`; Files of every open issue scanned. Overlaps are only PR #72 and the chain #74 then #75, plus #76 with #67.
  - No duplicates: issue search for brief, revision, reserved, importer, imported, 409 and handle.
  - Code read on PR #72 head fdf91ab: the client has no 409 merge. `server/api.ts:137-140` returns "Edited in another tab", and `src/storage.ts:313-316` requeues with the stale revision. So "saveDraft bumps the revision" would lock the owner out, and #77 takes the owner-sends-team-only-when-chosen route that the guest path already uses.
  - #76 reuses `by`/`byId` because `server/deletion.ts:43` (PR #32) anonymises turns by `byId`; a new `importedBy` field would have survived account deletion.
  - ADR 0013 is free on every `origin/*` branch.
- Not verified: no code run; I did not re-run the reviewer's probes. Whether anything besides a model change sets `target` is left to the #77 builder.
- Next: when PR #72 merges, label #74, #76 and #77 `agent-ready` + `lane:backend`. #76 only if #67 is not agent-ready. #75 after #74 merges.
- Problems seen (for the improver): zsh treats `$VAR:path` as a history modifier (`:s`, `:t`), so `git show $REF:server/x.ts` silently shows the wrong thing. Use `${REF}:path` in prompts and skills.

## 2026-12-19 16:20 UTC | reviewer | issue #70 (PR #72) re-review | done
- Did: re-reviewed `git diff 4ecf7de fdf91ab`. Blocking 1 fixed: the sync goes past /draft only on a RequestError with status 400 (src/storage.ts:265-266). ADR-0012 wording is accurate on the passing vs refused draft, the before/after loss cases and the stale owner save (S1). N1 is closed. Verdict: approve. Labels on #72: removed changes-requested and needs-rebase (branch contains origin/main e7c1848), added ready-for-owner.
- Verified (command and result): `npm test` 201/201, typecheck exit 0, ADR check passed, CI gate and notify success. Transient probe now ends with stored [t1, ask, reply]. Breaks: continue on any status -> the 503 test fails; stop on every error -> the refused-draft test fails; `manual == true` -> the hostile test now fails.
- Not verified: real Postgres; a real browser.
- Next: the owner accepts ADR-0012, then rebuild INTERVIEW.md. Planner: follow-ups for the owner/guest team lost update, the brief limit mismatch, the other free turn fields, server-reserved handles, and the importer stamp.
- Problems seen (for the improver): none new.

## 2026-12-19 17:53 UTC | planner | issue #45, #47, #79, #80 | done
- Did: Re-planned web search for the owner's change ("no custom search button; agents can perform search when need be"). Research `docs/research/2026-12-19-model-driven-search.md` (SDK check, per-model tool support, AgentCore re-check, OpenRouter, cost cap, Wikipedia recommendation, should-we-build-this BUILD SMALL TEST, system-design, UK/EU/US compliance) and spec `docs/specs/0005-model-driven-web-search.md`. Rewrote #45 (plain-words owner decision, recommends AgentCore with a cap). Rewrote #47 as part 1, server (tool loop in `relay`, AgentCore client, 2 searches per reply, each counted against the allowance, ADR 0010). New #79, part 2, client (Searching line, per-reply links, removes the button, `wantsSources`, `/api/search` and Wikipedia). New #80, OpenRouter follow-up (OpenRouter's own `openrouter:web_search`, user pays, ADR 0014). All three are `blocked`. Comments on #47, #55, #56, PR #51, #19 and PR #27.
- Verified (command and result): `ai` 7.1.5 has `tools`, `stopWhen`, `isStepCount` and a multi-step `stream`/`textStream` (d.ts and dist lines in the research file). A mock-model run streamed text, a tool call, the tool result and more text in one `streamText`, with usage summed (output in the research file). The Bedrock provider drops earlier tool results when `toolChoice` is `none` (`@ai-sdk/amazon-bedrock/dist/index.js:1874-1876`, `:2763-2775`). AWS tool-use page: Pixtral Large rejects tools on ConverseStream. AgentCore price, regions, IAM ARN, limits and acceptable use re-read 2026-12-19. `aws amplifygen3 integration connect agentcore help` gives "Unknown integration type 'agentcore'". File overlap from `gh api .../pulls/N/files` for all 27 open PRs.
- Not verified: ConverseStream tool support for GPT-OSS, DeepSeek V3.2, Mistral Large 3, Qwen3 x2, MiniMax M2.5 and Nova Pro (the AWS cards don't state it for the runtime endpoint; #47 requires a live check). How long AWS keeps query text. The owner's Amplify role setup, so the exact IAM steps are unknown. OpenRouter annotations in a streamed response.
- Next: the owner answers #45. Then #47 after PR #51 and PR #72 merge, then #79 after #47 and PRs #53, #63, #16. Close #55 and #56 if #45 picks AgentCore.
- Problems seen (for the improver): AWS replaced its per-model Converse features table with model cards, which list tool support per endpoint (runtime vs mantle). Planners should not assume "client-side tool calling: Yes" means ConverseStream.

## 2026-12-19 18:20 UTC | planner | issue #82 | done
- Did: The owner chose option 1 for sign-in lifetime (a server-side cap). Created #82 (agent-ready, lane:infra): `amplify.jsonc` `backend.auth.session` `{ expiresIn: 86400, updateAge: 172800 }`, local and preview evidence, and ADR-0015. Recommended closing PR #38 unmerged once #82 is proven. Commented on #36, PR #38, #20 (the notice sentence is true once #82 is in production) and #49 (re-scope if PR #38 closes).
- Verified (command and result): the key exists in the CLI's copy of the service schema, `~/aws-cli/awscli/customizations/amplifygen3/local/auth-config.schema.json` (aws-cli 2.43.7): `session` -> `SessionConfiguration` with `expiresIn` (300-31536000), `updateAge`, `freshAge`, `additionalProperties: false`, so there is no `disableSessionRefresh`. The no-slide logic comes from BetterAuth 1.7.7 `api/routes/session.mjs:155,179-181`. Overlap: no open PR touches `amplify.jsonc` or ADR 0015 (`gh api .../pulls/N/files`).
- Not verified: that the hosted service honours the values. #82 requires local and preview evidence. No `aws amplifygen3 local run` was done in this run.
- Next: builder on #82. The owner deploys production after the preview evidence, then decides on PR #38. Re-scope #49 if PR #38 closes.
- Problems seen (for the improver): #36 looked only in node_modules and the web docs. The authoritative `backend.auth` schema ships inside the AWS CLI install. Point builders and planners at it, for example in a skill reference.

## 2026-12-19 18:30 UTC | coordinator | log PRs #17-#83 | done
- Did: on the owner's request, combined the 20 log-only PRs (#17, #26, #33, #37, #39, #40, #44, #50, #52, #54, #57, #58, #62, #65, #66, #71, #73, #78, #81, #83) into this one branch. 32 PROGRESS.md entries not on main, sorted by time, exact duplicates dropped; research and spec docs from #50 and #81 copied unchanged. The originals are closed, not merged.
- Verified (command and result): no line of main's PROGRESS.md removed (`git diff origin/main -- PROGRESS.md | grep -c '^-[^-]'` = 0).
- Not verified: nothing run beyond that; no code changed.
- Next: owner merges this PR.
- Problems seen (for the improver): one PR per log entry makes the owner merge ~20 PRs and every merge conflicts with every other PR on PROGRESS.md/HANDOFF.md.

## 2026-12-19 19:00 UTC | reviewer | issue #42 | done
- Did: reviewed PR #85 (keyed-hash deletion record, holds, ADR-0009) at 1c499b1. Posted a COMMENT review, verdict changes requested; label `changes-requested`.
- Verified (command and result): `npm test` 236/236, `npm run typecheck` exit 0, `check-adr.sh` passed, ci-gate run 50522859023 success. Three mutations (insert after usage delete, purge ignores holds, skip throws) each fail tests.
- Not verified: deployed `get-user` 404 shape; whether `aws amplifygen3 var set --secret` strips a piped trailing newline; real Postgres.
- Next: builder fixes the ADR key procedure (secrets can't be read back, so the key must be generated into a password manager first); owner accepts in the PR that the production key is not set before the privacy notice (#27) is live.
- Problems seen (for the improver): the issue's own key command (`openssl rand | var set --secret`) makes the key unrecoverable; planners should check `var get help` before writing secret procedures. PR #85 carries a stale `needs-rebase` label (0 commits behind main).

## 2026-12-19 19:20 UTC | reviewer | issue #42 | done
- Did: re-reviewed PR #85 at 934f6f8 against my review of 1c499b1. Blocking 1 (key can't be read back; newline) and all should-fix items except the #25 timeout are fixed. Posted a COMMENT review, "Verdict: approve once the owner accepts the production-key ordering"; label `ready-for-owner`.
- Verified (command and result): `npm test` 239/239, `npm run typecheck` exit 0, `check-adr.sh` passed, ci-gate run 50524874487 success. Mutations: no key trim 4 fail, no key check before getUser 4 fail, no leading-`+` guard 1 fail, no NFC 1 fail.
- Not verified: deployed `get-user` 404 shape; real Postgres.
- Next: owner writes on PR #85 that the production key is not set until the privacy notice (#27) is live, and accepts ADR-0009; then merge.
- Problems seen (for the improver): none new.

## 2026-12-19 14:50 UTC | builder | issue #46 | done
- Did: `searchQuery` drops stop words and question phrasing; `wikiResults(data, query)` keeps only titles sharing a keyword with the query; `server/search.ts` passes the query. Tests use the real Wikipedia titles for the owner's ADE question (zero sources now), a World Cup positive case and a Japanese case.
- Verified (command and result): `npm test` 198 pass 0 fail; `npx tsc --noEmit` exit 0; `bash scripts/check-adr.sh origin/main` "ADR check passed"; 5 mutations each fail at least one test in `tests/search.test.mjs`.
- Not verified: the deployed app end to end (no browser run); how often real questions now get zero links.
- Next: review; the live-search build issue after #45.
- Problems seen (for the improver): no lint/format script, and default `prettier --write` rewrites whole files in a different style. A pinned prettier config would stop that.

## 2026-12-19 14:55 UTC | builder | issue #48 | done
- Did: `src/title.ts` (prompt, cleaner, model choice, one title call), `begin` in `src/store.ts` asks for a model title after the first reply and keeps the `titleFrom` fallback on failure or rename, `tests/session-title.test.mjs`.
- Verified (command and result): `npm test` 213 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed; 11 deliberate breaks each fail a test (rename check, empty-result check, error catch, deleted-session check, guest gate, title-once reset, own-account model, Nova choice, word cap, first line, reply cap).
- Not verified: a real model call (no Bedrock or OpenRouter in this run), so no real title for the owner's ADE question; CI at time of writing.
- Next: review; privacy notice sentence for #20 / PR #27; owner or planner decides on an AI Act ADR.
- Problems seen (for the improver): eu-law.md says every AI feature gets an ADR naming its AI Act category, but the planner's issue says no ADR and `scripts/check-adr.sh` does not require one. The two rules disagree.

## 2026-12-19 15:05 UTC | builder | issue #46 | done
- Did: PR #51 review should-fix items. `wikiResults` matches titles against Wikipedia's spelling suggestion too, and folds accents and marks (NFKD) on both sides. New tests: Shakespere typo, owner's question with the "trentino aces developers" suggestion, İstanbul and Zürich, a title made only of stop words.
- Verified (command and result): `npm test` 202 pass 0 fail; typecheck exit 0; `bash scripts/check-adr.sh origin/main` passed; breaks M6 (suggestion ignored), M7 (no folding), M8 (stop words as keywords), M9 (NFC) each fail one new test.
- Not verified: the deployed app end to end.
- Next: owner review of PR #51.
- Problems seen (for the improver): none new.

## 2026-12-19 15:15 UTC | builder | issue #48 | done
- Did: fixed the PR #53 review.
  - Blocking: the save test now flushes before releasing the title.
  - `cleanTitle` drops `<think>` blocks, code fence lines and HTML-like tags, keeps tabs as spaces, handles nested `)` in links and cuts by grapheme.
  - Added tests for format characters, emoji and reasoning blocks.
- Verified (command and result): `npm test` 216 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. Each of the 9 new breaks fails a test:
  - title save removed;
  - `\p{Cf}` removed;
  - cut by UTF-16 units, or by code points;
  - no think strip;
  - old order for tabs;
  - no fence skip;
  - old link regex;
  - no tag drop.
- Not verified: a real model title; whether any model streams `<think>` in content.
- Next: re-review of PR #53; the AI Act ADR goes to a separate planner issue.
- Problems seen (for the improver): a test that awaits a background save must flush the earlier queued write first. The writer batches for 350 ms, so the earlier write can hide a missing save.

## 2026-12-19 15:25 UTC | builder | issue #60 | done
- Did: visible "AI" label (screen readers read "AI model") on every model reply and on the streaming reply. Own, invited and imported messages get none. One sentence added to `instruction.reply`. One CSS rule using `--ink` and `--muted`. New `tests/ai-disclosure.test.mjs`.
- Verified (command and result): `npm test` 199 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` exit 0. Seven mutations (label removed from Message, label on human messages, label removed from LiveReply, prompt line removed, line added to synthesis, sr text removed, visible text not aria-hidden) each fail a test. Contrast computed for light and dark.
- Not verified: the live app (needs Docker and AWS sign-in); screenshots are of server-rendered markup with the app CSS. A real screen reader was not run. Whether models obey the new prompt line.
- Next: review; #47 rebases on this.
- Problems seen (for the improver): a mutation loop that restores with `git checkout -- <dir>` wipes uncommitted work, so commit before mutating. testing-strategy says not to assert on class names, but `sr-only` is what makes text screen-reader-only, so the test asserts on it.

## 2026-12-19 15:27 UTC | builder | issue #48 | done
- Did: re-review fix for PR #53. After the grapheme cut, titles are also capped at 120 UTF-16 units, and a zalgo test is added.
- Verified (command and result): `npm test` 217 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. With the cap removed, "cleanTitle caps the length of text made of stacked combining marks" fails (21 pass, 1 fail).
- Not verified: a real model title.
- Next: re-review of PR #53.
- Problems seen (for the improver): when a length limit changes unit (code units to graphemes), keep a byte or unit cap too. Graphemes have no size bound.

## 2026-12-19 15:30 UTC | builder | issue #59 | done
- Did: ADR-0011 (proposed): Tandem is the provider (also for own-account OpenRouter models); replies are 50(1) and 50(2), drafts 50(2), titles outside 50(2) (G1 para (68)), search not an AI system; duties table with gaps #60 (label) and #61 (marking, open). New facts: Tandem's Bedrock calls go through Converse, where G4 lists no Grok watermark field; OpenRouter documents no text watermark option; the 2 Dec 2026 extension only covers systems on the market before 2 Aug 2026.
- Verified (command and result): `bash scripts/check-adr.sh origin/main` "ADR check passed"; `npm test` 195 pass 0 fail. Sources fetched with curl and read as text (G1 51 pages, G3 102 pages).
- Not verified: official AI Act text (EUR-Lex HTTP 202); California statute (leginfo HTTP 403); OpenRouter watermark pass-through.
- Next: owner answers #61 and accepts ADR-0011; INTERVIEW.md rebuild; improver updates eu-law.md G rows.
- Problems seen (for the improver): eu-law.md G rows 65-67 are out of date; us-law.md H covers only automated decisions, not state AI-disclosure laws (California AI Transparency Act was amended by SB 1000 on 30 Sep 2026).

## 2026-12-19 15:38 UTC | builder | issue #60 | done
- Did: made the PR #63 review's two should-fix items. The test now checks that the label sits beside the handle on a reply that has a role chip. The screen-reader text is now ", AI model", so it reads "Sarah, AI model".
- Verified (command and result): `npm test` 199 pass 0 fail; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. Reviewer's R1 (badge after the role chip) now fails the model-reply test. Restoring the old text without the comma fails the model-reply and streaming tests.
- Not verified: a real screen reader; the live app.
- Next: owner merge.
- Problems seen (for the improver): overlap-notify adds `needs-rebase` when another agent branch changes PROGRESS.md or HANDOFF.md, even when origin/main has not moved and no rebase is possible.

## 2026-12-19 16:10 UTC | builder | issue #59 | done
- Did: fixed the PR #64 review in ADR-0011. 50(1) and 50(5) are now stated as unmet on main until PR #63 merges. Grok via Converse `additionalModelRequestFields` is marked undocumented and untested, with a test recipe. The market date now comes from the owner's #19 answer (build phase, no live users), so the duties must be met before launch. Also: the title-summary tension added for a lawyer, para (148) quoted as a gap analysis (this ADR is not one yet), the label named as the 50(1) control (the prompt line is a backup), the Simulated-turn badge noted, and full Art 3(3) cited.
- Verified (command and result): `bash scripts/check-adr.sh origin/main` "ADR check passed"; `npm test` 195 pass 0 fail; `git show --stat 20c54df` 46 files; SDK `dist/index.js:1582,2811,2926` read.
- Not verified: whether the production deployment is public; Grok watermark via Converse.
- Next: re-review of PR #64; owner answers #61 and accepts ADR-0011.
- Problems seen (for the improver): none new.

## 2026-12-19 18:10 UTC | builder | issue #59 | done
- Did: merged origin/main (PROGRESS both sides, HANDOFF kept branch copy). ADR-0011: owner says `production` is public, so Art 50(1), (2), (5) apply now, not before launch. 50(1) met once PR #63 merges; 50(5) partly (drafts #67, exports #68 have no AI label); 50(2) open on #61 (unanswered), export marking #68 waits on it. Search rows record #45: AWS AgentCore Web Search, the model decides when to search.
- Verified (command and result): `bash scripts/check-adr.sh origin/main` "ADR check passed"; `npm test` 207 pass 0 fail.
- Not verified: when `production` first became public; everything already in ADR-0011 "Not verified".
- Next: owner answers #61 and accepts ADR-0011; INTERVIEW.md rebuild.

## 2026-12-19 18:15 UTC | builder | issue #42 | done
- Did: deletion record and holds. Migration `20261219160000` (`deletion_records`, `holds`, RLS), `server/deletion.ts` (`emailHash`, `getUser` before deleting, record insert first in the deletion transaction, `skipHeld`, `purgeDeletionRecords`, `hash` command), `tests/deletion-record.test.mjs` (18 tests), `getUser` in the `tests/account-deletion.test.mjs` fake admin, ADR-0009.
- Verified (command and result): `npm test` 225/225 pass; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. Mutations each fail at least one test: purge ignores holds, `skipHeld` ignored, no `+tag` strip, any 404 treated as not found, purge off by a day, no record insert, no conflict clause, config fault throws. The new sign-up-date test failed on the first version (Postgres rejected a JS date string and rolled back the whole deletion) and passes after the fix. A Vite SSR bundle that imports `server/deletion.ts` starts normally (the `hash` command stays inert). CCPA §1798.105(d)(2) and §1798.140(ac)(2) read from cppa.ca.gov/regulations/pdf/ccpa_statute.pdf.
- Not verified: the deployed backend's `get-user` answer for a missing user; real Postgres (PGlite only); CI; `docs/INTERVIEW.md` not rebuilt (outside the file list).
- Next: review; owner accepts ADR-0009 and sets `TANDEM_EMAIL_HASH_KEY`; #29 and #25 follow-ups listed in the ADR.
- Problems seen (for the improver): the repo has no prettier config, so a bare `npx prettier --write` reformats files to a style the code does not use.

## 2026-12-19 18:39 UTC | builder | issue #42 | done
- Did: PR #85 review fixes. ADR-0009 key setup now saves the key in a password manager first and sets it with `printf %s` (secrets can't be read back), the same value goes to the #30 Lambda, and the production key waits for the privacy notice (#27). `server/deletion.ts` trims the key where it's read, skips `getUser` when there is no key, applies NFC, and keeps a local part that starts with `+` whole. `holds.since` defaults to the UTC date.
- Verified (command and result): `npm test` 239/239 pass; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` passed. Mutations each fail tests: key not trimmed (4), `getUser` before the key check (4), no NFC (1), leading `+` collapses (1).
- Not verified: whether `var set --secret` strips a newline from stdin (the trim makes it not matter); the deployed `get-user` answer for a missing user; real Postgres.
- Next: re-review; owner's written acceptance of the production-key ordering on PR #85.
- Problems seen (for the improver): none new.

## 2026-12-19 19:20 UTC | coordinator | PRs #51, #53, #63, #64, #85 | done
- Did: moved these PRs' PROGRESS.md entries here and reset their PROGRESS.md and HANDOFF.md to main's, so merging one no longer conflicts with the others. Their HANDOFF.md text stays in each branch's history.
- Verified (command and result): no line of main's PROGRESS.md removed.
- Not verified: nothing else; no code changed.
- Next: owner merges the code PRs in any order, and this one.
- Problems seen (for the improver): agent branches editing shared PROGRESS.md/HANDOFF.md make every merge conflict with every open PR.

## 2026-12-19 20:40 UTC | reviewer | issue #77 | done
- Did: reviewed PR #88 (owner save keeps a shared session's team, ADR-0013) at 9bc127d. Verdict: changes requested, 1 blocking. Posted as a COMMENT review, labelled `changes-requested`.
- Verified (command and result): CI gate pass. `npm test` 285/285, typecheck exit 0, check-adr passed. New tests fail 3/7 on main's code. On real Postgres 18.4 the merge `UPDATE` waits on a concurrent guest write and keeps the guest's team, so it is atomic. Merge cost on a 512 KB row is 0.45-0.48 ms. B1: a lone surrogate escape (`\udXXX`) in stored metadata gives 500 on every later save, including the owner's turns, an edit guest's `/draft` and `records/settings`. Proven in PGlite and Postgres 18.4. On main the same calls return 200. A `regexp_replace` fix was checked locally (all cases 200, the PR's 7 tests pass).
- Not verified: Aurora driver, live app.
- Next: builder fixes B1 and adds tests. The planner may add `src/components/SettingsPage.tsx` and `src/store.ts` to #77 so the two missing `modelsChanged` calls (S1) ship in this PR.
- Problems seen (for the improver): builders guard only the one Postgres JSON error they reproduced. The repo has no shared note that Postgres JSON parsing refuses both `\u0000` and lone surrogates.

## 2026-12-19 20:40 UTC | planner | issue #92, #93 | done
- Did: filed the owner's two UI reports of 2026-12-19. #92 (agent-ready, lane:frontend): don't fetch share links. Instead, say up front that Claude and ChatGPT shared chats must be copied, with Open, Copy and Paste steps, and no red error before the user acts. #93 (agent-ready, lane:frontend, accessibility): delete or leave a session in a centred Radix dialog (`ui/dialog.tsx`), with matching Cancel and Delete buttons, focus on Cancel, alertdialog semantics, dark mode, and shared-session text from #23 A1. #93 also lists the other destructive actions with no confirmation, and the five hard-coded reds.
- Verified (command and result): import code `src/imports/sources.js` `readLink` refuses `kind:'share'` by design; `dialog.js:131` throws the red error. `curl` on claude.ai/share/<random uuid>: 200 app shell (`document_variant;desc=shell`, `x-robots-tag: none`, CORP same-origin, Cloudflare `challenge-platform` script), with messages loaded from an internal `/api/chat_snapshots/` path that robots.txt disallows for `*`. chatgpt.com/share/<random>: 404, no challenge. Terms that forbid automated access: Anthropic Consumer Terms §3, OpenAI Terms of Use (ROW and EU) "What you cannot do", Google Terms "Don't abuse our services". Overlap: `gh api .../pulls/N/files` for #16 #22 #27 #31 #86 #88 #89 #90 #91 and the Files lists of all open issues. No overlap with either new issue, or between them.
- Not verified: a real ChatGPT share page's content (no public example in OpenAI's docs; the owner's link was not used). What a copy from a share page looks like to `parseTranscript`. Whether deleting a shared session removes invitees' access (#93 makes the builder confirm this before coding).
- Next: builders on #92 and #93 in parallel. After PR #91 merges: a `--danger` token, then confirmations for Stop sharing, Remove person and Disconnect.
- Problems seen (for the improver): `src/store.ts` names the cost check `'confirm'`, which reads like a generic confirm modal. A clearer name (for example `'cost'`) would stop agents trying to reuse it.

## 2026-12-19 20:55 UTC | reviewer | issue #47 (PR #90) | done
- Did: reviewed draft PR #90 (head 99b4678): Done-when list, senior-review, api-and-data, system-design, trusted-stack for `@aws-sdk/client-bedrock-agentcore`, CI, owner IAM steps. Posted the review as a COMMENT with "Verdict: changes requested" (3 blocking, plus 1 security item that needs a fix or the owner's acceptance) and labelled it `changes-requested`.
- Verified (command and result): `npm test` 287/287 pass; `npm run typecheck` 0; `check-adr.sh` passed; ci-gate run 50535407413 success; `npm audit` same 2 as main. Mock-model probe: when the step limit stops the loop, the client gets "Let me check." with finish_reason `tool-calls` after 4 model calls (blocking 1); `onUsage` 208 = 4×52, so usage is summed across steps. AI SDK default onError logs `APICallError`, but inspect depth hides `requestBodyValues`, so no prompt or query is logged.
- Not verified: the live model check and the IAM steps (no AWS account access); the `prepareStep` fix option against the Bedrock provider.
- Next: builder fixes blocking 1-3 and should-fix 1-2. Owner or planner decides on blocking 4 (shared-turn sources, tracked on #79) and on the production gap before the permission. Owner then runs the corrected steps.
- Problems seen (for the improver): the builder wrote an IAM policy without the aws-amplify skill's role-first reference. That reference has the scoped `amplifygen3:Connect` ARN and the log statements a hand-made role needs. Point builders at it for any IAM or role change.

## 2026-12-19 20:40 UTC | reviewer | issue #67 | done
- Did: reviewed PR #89 (AI label on synthesis drafts, version history and the disagreements heading). Verdict APPROVE, posted as a comment, label `ready-for-owner`. Blocking 0, should-fix 0, optional 4: use aria-labelledby on the disagreements `<aside>` (Review.tsx:16); duplicated createServer helper in the test; no test for a partly accepted `Synthesis · … · N of M changes` tag; a gap that predates this PR, where the pending-proposal view ("N changes from @Sarah", Review.tsx:66) has no AI label when there are no disagreements. No issue tracks that gap; the planner should open one.
- Verified (command and result): fresh `npm ci` on 11725bb. `npm test` 283/283. `npm run typecheck` exit 0. 5 mutations, each fails at least 1 test (9/9 baseline). `vite build` exit 0 and `grep -rl inline-dialog build` finds 0 files (the test plugin does not leak). CI gate/notify success. All tag writers listed (workspace.js:105 callers, runner.ts:162, store.ts:723): the `startsWith('Synthesis')` rule separates model and human tags. Headless screenshots of server-rendered markup at 1280px light and dark and at 375px light.
- Not verified: a real screen reader; the running app (Docker and AWS sign-in needed).
- Next: owner merges #89. Planner opens an issue for the AI label in the proposal review view. #61 decides the labels for Manual edit, Restored and Combined takeaways.
- Problems seen (for the improver): another reviewer run had `agent/agent-logs-3` checked out in a shared scratchpad worktree, so I committed from a detached worktree and pushed HEAD to the branch. Concurrent reviewers appending to one log branch can race on push.

## 2026-12-19 21:05 UTC | reviewer | issue #77 | done
- Did: re-reviewed PR #88 at e485545. Verdict: approved, 0 blocking. Posted as a COMMENT review, labelled `ready-for-owner`. B1 (lone surrogates) is fixed with the regex I checked. "First to respond" now calls `modelsChanged`. I agree with the builder that `importChat` needs no call: `makeSession` copies the target's model fields unchanged (`src/imports/session.js:54`), so my earlier S1 about it was wrong.
- Verified (command and result): CI gate pass. `npm test` 293/293, typecheck exit 0, check-adr passed. With the NUL-only `replace` put back, 6 tests fail (the high and low surrogate cases for owner, guest-draft and settings).
- Not verified: Aurora driver, the live app, the Settings handler in a browser.
- Next: the owner accepts ADR-0013 and merges. Then rebuild INTERVIEW.md. Open a separate issue for turns holding NUL or a lone surrogate (turns insert).
- Problems seen (for the improver): my first review misread `importChat` as replacing the team without tracing `makeSession`. Trace the callee before flagging a caller.

## 2026-12-19 21:00 UTC | planner | issue #95, #96, #97 | done
- Did: filed follow-ups from PR #88 (ADR-0013 and its review) and PR #89. #95 (agent-ready, lane:backend): `saveDraft` reads then writes `metadata` with no check, so an owner save in between is overwritten; fix with a compare-and-swap on the text column, plus an ADR-0012 section. #96 (blocked by #88 and #95, lane:backend): U+0000 or a lone surrogate in a turn or version makes every save fail (turns, versions and `appendTurns` inserts); fix by replacing them with U+FFFD in one stringify helper. #97 (blocked by #89, lane:frontend): the proposal heading "N changes from @Sarah" has no AI badge when there are no disagreements; also `aria-labelledby` on the disagreements aside. Commented on #76, PR #88 and PR #89.
- Verified (command and result): PGlite `json_array_elements($1::json)`: NUL "unsupported Unicode escape sequence", lone high and lone low "invalid input syntax for type json", emoji pair ok, `toWellFormed()` and NUL replacement ok. Code: `server/sharing.ts:161-212` (two `db.atomic` calls, unguarded update), `server/database.ts:103,107`, `server/sharing.ts:246`, `Review.tsx:66` on the PR #89 branch. Overlap: files of PRs #16 #22 #27 #31 #86 #88 #89 #90 #91 and open issue file lists. #95 overlaps none (#76 is blocked and now waits for it).
- Not verified: the compare-and-swap fix (only specified); that a real Postgres gives the same errors as PGlite (PR #88 review saw the surrogate error on Postgres 18.4).
- Next: builder on #95. #96 after #88 and #95 merge; #97 after #89 merges.
- Problems seen (for the improver): ADR-0013's other follow-up (an owner save overwriting a guest's brief or draft) is left to the owner by the PR #88 review. No issue was filed for it.

## 2026-12-19 20:55 UTC | reviewer | issue #49 | done
- Did: reviewed PR #94 (idle tab shows sign-in on ended poll or token refresh). Verdict approved, 0 blocking, 3 non-blocking (no test for the owner-404 guard; ADR-0008 "Why" lines 96-98 and 154 still say 12 minutes / next action; no browser test). Posted as COMMENT review, labelled `ready-for-owner`.
- Verified (command and result): ci-gate run 50536833017 success on e559025; fresh worktree `npm ci`, `npm test` 283/283, `npm run typecheck` exit 0, `check-adr.sh` passed, new test file 5/5; vite build with empty backend URL has no 10-minute interval, with a URL it has `setInterval(...location.reload()...,10*6e4)`; 3 mutations of src/store.ts: 2 caught, dropping `&& s.guest` survives.
- Not verified: browser end-to-end; hosted auth answer on /auth/token after a server-side expiry (ADR-0015 line 119 shows 401 on the local backend image).
- Next: owner decides on PR #94, including whether about 20 minutes past a day is acceptable for an idle tab.
- Problems seen (for the improver): the main checkout has no node_modules, so a reviewer worktree needs `npm ci` before tests run (first run failed with ERR_MODULE_NOT_FOUND).

## 2026-12-19 21:40 UTC | reviewer | issue #47 (PR #90) re-review | done
- Did: re-reviewed head eab168b against my review at 99b4678. All 4 blocking items and should-fix 1-4 are fixed. INTERVIEW.md is recorded as follow-up. Posted a COMMENT with "Verdict: approve — safe to merge with search off; live check gates turning it on" and labelled it `ready-for-owner`. Commented on #79: `appendTurns` now drops member-sent `sources`, so #79 needs a server-trusted way to store reply links.
- Verified (command and result): `npm test` 290/290; typecheck 0; build 0; `check-adr.sh` passed; ci-gate run 50537568781 success on eab168b. Owner-step CLI fields checked against `aws amplifygen3 var help` and the aws-amplify references (`EnvironmentRoleArn`, `EnvironmentRolePermissionMode`, var takes effect on the next deploy).
- Not verified: live model check, IAM steps, policy JSON against the IAM validator (no AWS access).
- Next: owner merges if they want to (search stays off), then runs owner steps 1-5 in preview. The builder fills the ADR model table and sets `search: false` on failing models. Production gets `TANDEM_WEB_SEARCH=on` only after #79. A `docs/INTERVIEW.md` rebuild issue is still needed.
- Problems seen (for the improver): none new.

## 2026-12-19 20:51 UTC | reviewer | issue #93 | done
- Did: reviewed PR #98 (delete/leave a session in a centred alertdialog). Verdict: changes requested, 1 blocking. The guest copy "You need a new invite to rejoin" is false: the invite token is stable per session (server/sharing.ts:7-13), and join() accepts it again after leave() (server/sharing.ts:29-47). Suggested "You’ll need its invite link to rejoin." 3 non-blocking items: shared and dark screenshots missing from the coordinator's folder, the role/initialFocus/description wiring is untested, and the dialog does not name the session. Posted as a COMMENT review, labelled `changes-requested`.
- Verified (command and result): CI `gate` success on b408316. Fresh worktree, `npm ci`: `npm test` 282/282, `npm run typecheck` exit 0, delete-confirm tests 4/4. 2 mutations, each caught (3 pass, 1 fail). Radix 1.3.4 source (index.mjs:261, 285-290) shows the role override works and existing dialogs are unchanged. Delete is idempotent (store.ts:369). The shared-delete wording matches server/database.ts:80-84. Mobile footer layout checked from the CSS (react.css:65, style.css:224/298, react.css:245).
- Not verified: screen reader, live app, 375px render, Space-key selection path.
- Next: builder fixes the guest copy and its test (or the owner accepts the issue wording), then re-review.
- Problems seen (for the improver): issue text can fix UI copy that the server code contradicts. Planners should check behaviour claims in copy against the server code, as point 10 did for the owner case.

## 2026-12-19 21:15 UTC | reviewer | issue #92 | done
- Did: reviewed PR #99 (shared-chat links show copy-and-paste steps, no early red error). Verdict: changes requested, 1 blocking. The privacy line "Tandem doesn't contact Claude/ChatGPT" (src/imports/sources.js:35) claims more than is true, because sessions can send imported messages to Claude (server/bedrock.ts:31, GOAL.md says Claude comes through OpenRouter). Suggested "Tandem doesn't open this link." 5 non-blocking items: aria-describedby from the textarea to the lead, keep `disabled` over `aria-disabled` (owner's call), an undefined name for a future share host, the placeholder repeats the label, and the DOM wiring has no tests. Posted as a COMMENT review, labelled `changes-requested`.
- Verified (command and result): ci-gate run 50538440134 success on 7a55dd6. In a fresh worktree after `npm ci`: `npm test` 280/280, typecheck exit 0, import tests 18/18 including the unchanged never-fetch test. Mutation `ready:!!pasted` was caught (17 pass, 1 fail). Contrast recomputed: muted 4.80, lead 6.20, footnote 5.23 (light). Looked at 3 of the builder's harness screenshots.
- Not verified: `npm run dev` signed-in app, a real keyboard or screen reader run. The dark theme is unreadable because of #100, which exists on main and is not blocking.
- Next: builder changes the privacy copy and its test assertion, then I re-review.
- Problems seen (for the improver): issue #92 Done-when 4 asked for "Tandem does not contact the provider" copy without checking that the provider's models are reachable from sessions. Copy that makes privacy claims needs checking against the model catalogue.

## 2026-12-19 18:25 UTC | builder | issue #82 | partial
- Did: `amplify.jsonc` `backend.auth.session` `{ expiresIn: 86400, updateAge: 172800 }`; ADR-0015. Updated the recommendation because PR #38 merged mid-run. Draft PR.
- Verified (command and result): `aws amplifygen3 local run` accepted the config; `list-sessions` `expiresAt - createdAt` = 86400.0 s; temporary 300/600: `expiresAt` unchanged at ~1 and ~4 min, gone at 5 min 3 s (list 401, get-session null, token 401); control 300/0 moved `expiresAt` by 60 s. `npm test` 218/218, typecheck exit 0, `check-adr.sh` passed.
- Not verified: preview deploy (not run; README does not name preview as the default); hosted BetterAuth version; the sign-in screen in a real browser after expiry; `docs/INTERVIEW.md` not rebuilt (outside #82's Files list).
- Next: owner runs the preview check from the PR body.
- Problems seen (for the improver): PR #38 merged while #82 assumed it stayed open; planner recommendations that depend on another PR's state go stale fast.

## 2026-12-19 21:16 UTC | planner | issue #103 | done
- Did: The owner reported an incoherent transcript ("hello", then "@DeepSeek what is B2B?"). I rebuilt the exact reply prompts with `buildPrompt` on origin/main 7c4d61e and found 6 causes:
  - The latest request sits before the Transcript, and the @mention is stripped with no "addressed to you" label.
  - "Add a different point", the Co-create mode line "Build on prior contributions" and the "name them if you are building on" rules force recaps and extra questions.
  - The vague-idea question rule fires on "hello". Format "Product brief" and the role tasks assume a product.
  - `route()` sends any message without @ to all selected models.
  - There is no voice or format guidance, only list mechanics.
  - "Takeaway:" is forced on every reply.
  - Created #103 (agent-ready, lane:backend). Files: `core/prompt.ts`, `src/models.ts` `route()`, `tests/reply-coherence.test.mjs` (new), `tests/runner.test.mjs` lines 47-64, ADR 0016, INTERVIEW.md if changed.
  - The issue includes the EU AI Act check: the Art 50(1) sentence stays word for word.
  - Commented on #79 about the shared test file.
- Verified (command and result):
  - `node build.mjs ds2`: full prompt pasted in #103.
  - Live Bedrock us-east-1 `converse` with the built prompt:
    - DeepSeek V3.2, 3 runs: 1 run did not answer "what is B2B?". The other 2 answered, then recapped every model and added a question ("To avoid repeating and continue co-creating… a different point would be").
    - Mistral Large 3 as second speaker after "hello": no greeting, two bare bullets.
  - Overlap: `gh api pulls/N/files` for #16, #22, #27, #31, #86, #98, #99 and #102, plus open issue Files lists. None touch the planned files. #79 (blocked) shares `tests/runner.test.mjs`.
- Not verified: GPT-OSS 120B was not run live. The existing test suite was not run, because the scratch worktree's node_modules were stale.
- Next: builder on #103, including the live before/after check.
- Problems seen (for the improver): `scripts/adr-paths.txt` pattern `models?` matches `src/models.ts` (mention routing, not a data model). Every routing change then needs an ADR. Consider anchoring that pattern to data-model paths.

## 2026-12-19 21:30 UTC | reviewer | issue #100 | done
- Did: reviewed PR #102 (import dialog dark mode). Verdict approve, posted as a COMMENT review, label `ready-for-owner`. 0 blocking. Should fix: dark `--link`/`--warn-text` tokens for #8b74e8/#e0b060 (theme.css:77, :216, :228); follow-up to tokenise import.css after #99; pre-existing `.modal-body p` (1,1,1) specificity at theme.css:49.
- Verified (command and result): CI gate SUCCESS; clean `npm ci`, `npm test` 338/338, typecheck exit 0, ADR check passed; new test 17/17, 15 fail with main's theme.css and 8 fail with `dialog` removed from :is(); contrast recomputed in Python (lowest 4.86); the only native `<dialog>` on any agent branch is src/imports/dialog.js:15 (Dialogs.tsx and PR #98 use Radix div.dialog); `git merge-tree` against #82, #98 and #99 branches has no conflicts; builder screenshots viewed.
- Not verified: Safari/Firefox; signed-in app shell; screenshots not attached to the PR.
- Next: owner decision on #102; follow-up issue to replace hard-coded colours in src/imports/import.css with tokens after #99 merges.
- Problems seen (for the improver): issue #100's file list ("dark dialog selector only") contradicted its own Done-when (4.5:1 on body text), so the builder had to deviate. overlap-notify adds `needs-rebase` when any other agent branch touches the same file, even when main has not moved, so the label is often stale.

## 2026-12-19 21:50 UTC | reviewer | issue #95 | done
- Did: reviewed PR #104 (`saveDraft` compare-and-swap on the metadata text). Verdict: approved. Posted as a COMMENT review with label `ready-for-owner`. Blocking: 0. Optional notes:
  1. `server/sharing.ts:218` sends the full `written` metadata once per version insert (at most 20). A single CTE statement would send it once.
  2. ADR-0012:124 still cites the old `sharing.ts:204`.
  3. INTERVIEW.md rebuild (AGENTS.md §6) is outside the issue's file list. Owner to decide on a follow-up.
- Verified (command and result):
  - CI gate SUCCESS on eb78be7.
  - Clean `npm ci`: `npm test` 323/323, typecheck exit 0, ADR check passed.
  - `tests/draft-race.test.mjs` fails 2/2 with main's sharing.ts.
  - A throwaway PGlite race test with NUL and lone surrogates in the owner and guest fields passed. The CAS held, versions were stored once, and a resend stayed at 1 row. The metadata column is `text` with no collation.
  - On 3 lost tries, the client shows a 500 alert with Retry, and the draft stays queued (storage.ts:279-281, main.tsx:318-323).
  - The warn line logs only the randomUUID session id.
- Not verified: the production pg pool and the database collation (I ran PGlite only).
- Next: owner decision on #104. After it merges, unblock #76 and #96, which both touch server/sharing.ts.
- Problems seen (for the improver): the main checkout has no node_modules, so a reviewer worktree needs its own `npm ci`. AGENTS.md §6 requires an INTERVIEW.md rebuild when an ADR changes, but planners leave INTERVIEW.md out of issue file lists, so builders must choose between the two rules.

## 2026-12-19 21:34 UTC | reviewer | issue #101 (PR #105) | done
- Did: reviewed PR #105 at cc623fd (start screen: the mode dropdown is replaced by the composer's slash command list). Verdict: approved, 0 blocking. Posted as a COMMENT review with the label `ready-for-owner`. Traced the Settings default: Welcome.tsx:125 `start(idea.trim())` → welcome.js:42 → `store.create` (store.ts:356-362, no mode) → `newSession`/`applyDefaults` (session.ts:27-36, resynced at store.ts:213) → `readCommand(s.input.trim(), s.mode)` at store.ts:520. The default applies. The Composer refactor (`CommandList`, `insertCommand`, `type="button"`) does not change behaviour, because the composer has no `<form>`. The draft `mode` → `/Mode text` conversion is correct and tested.
- Verified (command and result): CI gate and notify pass. In a fresh worktree with `npm ci`: `npm test` 329 pass 0 fail; `npx tsc --noEmit` exit 0; `node --test tests/welcome-command.test.mjs` 8 pass. Mutation: changing `start(idea.trim(), 'Co-create')` makes tsc fail with TS2554, so the type guards the wiring that has no DOM test. Chrome harness (plain Vite config, `mountWelcome`, `begin` stubbed, not committed): `plain idea` + Enter recorded `begin("plain idea", undefined)` and `pendingMode` null; `/` opened the four-row list. In iframes the list stayed on screen at 740x360, 375x420 and 375x667, overlapping the nav by about 10px at 740x360.
- Not verified: a phone with the on-screen keyboard (the start screen has no sheet placement like the composer's `fit()`); a real screen reader; the full app (`npm run dev` gives a 503 on /api/me without the Amplify local stack).
- Next: owner decision on #105. Follow-ups: remove the dead `defaultMode` and `start` mode argument in main.tsx/welcome.js; fix the selected-row note contrast in team.css (4.19:1 / 4.27:1); consider sharing the slash keydown handler between Welcome and Composer.
- Problems seen (for the improver): `npm run dev` cannot render the app without the Amplify local stack (React is served as raw CJS and /api returns 503), so every UI reviewer and builder writes their own plain-config harness. A committed review harness script would save repeated work.

## 2026-12-19 22:20 UTC | reviewer | issue #103 (PR #108) | done
- Did: reviewed PR #108 at 2869bb6 (coherent replies: latest message last, answer-first rule, small talk to the lead in `route()`, ADR-0016). Verdict: changes requested, 1 blocking. Posted as a COMMENT review with the label `changes-requested`.
  - Blocking: a model given a turn by another model's `@Handle` (core/runner.ts:111-121) now reads the person's message last, and the instruction tells it to reply to that message. It re-answers the person instead of the question it was asked. The fix fits inside `buildPrompt`: write the caller's `@` turn last.
  - Non-blocking: ADR Consequences should record this trade-off. Handoff mode's peer is no longer last. Open a follow-up issue for the empty Takeaway case.
- Verified (command and result):
  - CI gate SUCCESS. Clean `npm ci`: `npm test` 329/329, typecheck exit 0, ADR check passed. ai-disclosure test unchanged.
  - Kept sentences: `grep -cF` gives 1 on both base and PR.
  - Two mutations of my own each fail 1 new test.
  - Live Bedrock (us-east-1, Mistral Large 3), @-handoff, 5 runs base vs PR: re-answer of the person's question 0/5 → 5/5, and 1/5 after ignores the @ question. Handoff mode, 3 runs: 3/3 → 1/3 continue GPT's step, and 1 run invented café data.
  - `route()` probe: "hi, can you review my plan" and "Thanks! Now draft it" reach every model. Budget stress test: the prompt stays ≤ 24,000 with the request tail kept up to 14 attachments. Today's limit is 10.
  - `server/bedrock.ts:149` untrusted-content line not in the diff.
- Not verified: the DeepSeek B2B and hello runs (relied on the builder's raw final.json); OpenRouter models; the Composer label in the app; the Art 50 text was not re-fetched.
- Next: builder fixes item 1 in core/prompt.ts (or the owner accepts the regression in writing), then re-review.
- Problems seen (for the improver): the issue scoped `core/runner.ts` out and described `buildPrompt` changes as "request position and label only". So the builder treated a regression it found as out of scope, although the fix fits inside the allowed file. Planners could add a Done-when line: "no regression in model-to-model @ turns" whenever prompt order changes.

## 2026-12-19 22:45 UTC | reviewer | issue #103 (PR #108, re-review) | done
- Did: re-reviewed PR #108 at 1e9d8ba. Verdict: approved, 0 blocking. Posted as a COMMENT review with the label `ready-for-owner`. My earlier blocking item is fixed: `buildPrompt` writes the @-calling model's turn, or the previous speaker in Critique and Handoff, after the person's message. Two non-blocking gaps remain:
  1. The caller is found only via `messages.at(-1)`, so a caller that is not the last speaker is missed. The fix is `findLast` after the request.
  2. An @ written only in a Takeaway line is not detected.
- Verified (command and result):
  - CI green. Clean `npm ci`: `npm test` 332/332, tsc exit 0, ADR check passed. ai-disclosure test unchanged.
  - The must-keep sentences give `grep -cF` 1 on both base and head.
  - Live on Bedrock (Mistral Large 3), 3 runs: the @-call is answered first 3/3, and the person is re-answered 0/3. Handoff continues 2/3 clearly.
  - Probes count each turn exactly once in Critique and Handoff, with a quote, after an errored turn and with a stale @. The budget holds with a 20,000-character call turn.
- Not verified: OpenRouter models; the Composer label in the app.
- Next: owner decision on #108. Follow-ups: `findLast` for the caller and the Takeaway @ scan in core/prompt.ts; the empty-Takeaway case in core/runner.ts:88.
- Problems seen (for the improver): none new.

## 2026-12-20 11:50 UTC | reviewer | issue #96 (PR #112) | done
- Did: reviewed PR #112 at 931234a. Verdict: approved, 0 blocking. Posted as a COMMENT review, labelled `ready-for-owner`. `wellFormedJson` (server/database.ts:135) covers the turns, versions and guest turns inserts. The saveDraft metadata compare is unchanged. `appendTurns` still drops sources and overwrites `by`/`byId`.
- Verified (command and result): CI gate success on head. With a clean `npm ci`: `npm test` 384/384, tsc no errors, ADR check passed. The new test file against main's server files: 9 fail, 1 pass (the guard). PGlite probes: a guest turn with a forged by/byId/sources is stored as Bea with no sources and U+FFFD. Bench at 4.3 MB: 5.1 ms vs 7.8 ms.
- Not verified: real Aurora Postgres (PGlite only).
- Next: owner decision on #112. Follow-ups outside the scope of #96:
  - `saveDraft` version body still uses `JSON.stringify` (server/sharing.ts:216). The escapes are stored, but nothing parses them in SQL.
  - A NUL in a display name gives a one-off 500 on invite/join (sharing.ts:11 and :38, api.ts:183).
  - `metadata.images` keys are not validated (database.ts:105).
- Problems seen (for the improver): GitHub refuses APPROVE because builder and reviewer share one account, so verdicts go out as COMMENT reviews with a label.

## 2026-12-20 11:46 UTC | reviewer | issue #110 | done
- Did: reviewed PR #113 (head 6f63c60). Verdict approved, posted as a COMMENT review with the label `ready-for-owner` (https://github.com/mustaphi-dev/tandem/pull/113#pullrequestreview-6429988993).
- Verified (command and result): ci-gate run 50620286982 on 6f63c60 passed. In a separate worktree after `npm ci`: `npm test` 382/382, `npx tsc --noEmit` exit 0, `check-adr.sh` passed. I put main's copy of runner.ts, workspace.js, team.css and api.ts back one at a time, and each new test failed. `prototype` as a handle is safe: every container keyed by a handle is a plain object or comes from JSON (I grepped server, core and src, and checked in node). Item 4 changes no behaviour (Welcome.tsx:125 never passed a mode; store.ts:520 applies the Settings default). The hover fix stays inside `#mentions.commands`. Selected+hovered light row is 5.97:1.
- Not verified: computed styles in a real browser (I relied on the CSS and the test); real model output with an empty Takeaway.
- Next: owner merges #113. Follow-up issue for the same dark hover bug in the @mention list (team.css:18).
- Problems seen (for the improver): the contrast test models the CSS cascade by hand, so it will not catch future specificity changes.

## 2026-12-20 UTC | reviewer | issue #106 | done
- Did: reviewed PR #114 (head 65e432a). Verdict approved, 0 blocking, posted as a COMMENT review with the label `ready-for-owner` (https://github.com/mustaphi-dev/tandem/pull/114#pullrequestreview-6430019290). Two owner decisions: (A) the six raw importer greys and darks kept to hold light mode steady; two of them already fail AA in light (#777785 4.41:1, #898995 3.46:1), so tokenising the greys would improve light mode; (B) the selected-session icon turns ink in dark mode (theme.css:99 now applies, same as light).
- Verified (command and result): CI `gate` passed. In a detached worktree: `node --test tests/*.test.mjs` 387/387. With main's three CSS files, the two new or changed test files fail 15 of 30. I built my own 100-probe headless-Chrome computed-colour diff (real dialog markup: delete, importInfo, cost, roles, mode, search, history, help, importer, sidebar, auth). It found exactly the 8 differences the builder reported, and no dialog paragraph changed. I grepped every colour rule on the de-ID'd selectors: only theme.css:99 is in the specificity gap. Contrast recomputed and matches the PR.
- Not verified: Firefox and Safari; the signed-in app shell.
- Next: owner decides A and B and merges. Follow-ups: tokenise the importer greys (fixes a light AA failure), fix the ID inside :is() at theme.css:58, add a `--danger` token.
- Problems seen (for the improver): the PR body said one review-stage screenshot was stuck on "Reading…". Three of four were, so there is no dark screenshot of the review stage. Builders should open their screenshots before describing them.

## 2026-12-20 UTC | reviewer | issue #76 | done
- Did: reviewed PR #116 (head 3f63fc0). Verdict: changes requested, 1 blocking item. Posted as a COMMENT review with the label `changes-requested` (https://github.com/mustaphi-dev/tandem/pull/116#pullrequestreview-6431050089). Blocking: `server/sharing.ts:247,262` stamps only `manual === true`, but `.passthrough()` stores `manual: 1` as sent and the badge (`Transcript.tsx:76`) treats any truthy value as imported. A member can still post an "Imported" turn with no importer, which looks like the owner's own import. Fix: normalise `manual` in the same map, and add a test.
- Verified (command and result): CI `gate` success. In a fresh worktree after `npm ci`: `npm test` 410/410, `npx tsc --noEmit` exit 0, `check-adr.sh` passed. I undid the strip, the stamp and the dialog line in turn, and each made a test fail. A probe test showed `manual: 1` stored with no by/byId (`{"id":"probe","author":"GPT",...,"manual":1}`).
- Not verified: production rows with a forged `by` on manual turns (no database access). The owner should run the count query in the review.
- Next: the builder fixes item 1, then re-review. Owner: decide on the old-rows cleanup (follow-up, not blocking). The owner path not stripping `by` is acceptable: the owner could already set `by` on `You` turns, which the transcript shows.
- Problems seen (for the improver): the issue specified `manual: true` where the client checks for truthy. Planners should check how readers test a flag before writing the server rule.

## 2026-12-20 UTC | reviewer | issue #75 | done
- Did: reviewed PR #117 (head e2fd50d). Verdict: approved, 0 blocking. Posted as a COMMENT review with the label `ready-for-owner` (https://github.com/mustaphi-dev/tandem/pull/117#pullrequestreview-6432352497). Follow-ups: F1 tell the guest when /draft drops a context, via a live region; F2 (owner decision) a character count or paste notice, since maxlength cuts silently and #75 excluded a counter; F3 check `workingDraft` max 200000 for the same guest-blocking 400, and fix two comments (`server/api.ts:234` is narrower than the code; `src/storage.ts:262` gives an example that is no longer true).
- Verified (command and result): CI `gate` success. In a worktree at e2fd50d after `npm ci`: `npm test` 413/413, `npx tsc --noEmit` exit 0. Each of these made a test fail: removing `.catch`, removing each of the four maxLength attributes, and making the writer treat 400 like other errors (the last fails the changed sharing test, so it still covers #70's path). I probed /draft with string, null, array, partial and over-limit contexts: each returned 200 and left the stored context unchanged. A non-object body and a 121-character tag still return 400.
- Not verified: maxlength in a real browser, including paste and a value already over the limit; the full client path for a `workingDraft` over 200000.
- Next: owner merges #117 and decides on F2. A planner files F1 and F3.
- Problems seen (for the improver): the server comment described only the case the issue named, while `.catch` covers every invalid context. Builders should word a catch-all's comment for everything it catches.

## 2026-12-26 14:40 UTC | reviewer | issue #79 (PR #118) | done
- Did: reviewed PR #118 (head c79e727). Verdict: changes requested, 1 blocking item. Posted as a COMMENT review with the label `changes-requested` (https://github.com/mustaphi-dev/tandem/pull/118#pullrequestreview-6515000926). Blocking: no test covers the claim that a failed reply keeps its links (`core/runner.ts:122`), which is an AWS citation path. Traced every path that should show links. Paths that lose them: a member's searched reply once saved (`server/sharing.ts:259`), and the session title, which can search with no links shown (`src/title.ts:67-75`, `server/api.ts:362`).
- Verified (command and result): CI gate passed with 408/408. Locally after `npm ci`: `npm test` 408/408, `npm run typecheck` exit 0, `check-adr.sh` passed. Ran 16 mutations: 13 were caught, 3 survived (sources lost on error, `searching = undefined`, the abort guard in onEvent). `git merge-tree` with PR #16 conflicts only in `HANDOFF.md`, and that conflict already exists against main; with PR #117 it is clean. Grep found no callers left for the removed search code. Contrast recomputed: 6.08, 5.73, 7.16. Looked at the 10 screenshots in the builder's scratchpad.
- Not verified: a live AgentCore search (the organisation's SCP denies `InvokeWebSearch`); a real screen reader; links on an owner's reply as a member sees them (`readShared` read, not tested).
- Next: the builder adds the failed-reply test. A planner files issues for member reply links, for title calls not searching, and for ADR 0011 and INTERVIEW.md. Before `TANDEM_WEB_SEARCH=on` in production, the owner decides on member links and the privacy notice (PR #27).
- Problems seen (for the improver): the issue's line-level scopes ("readStream only", "Nothing else in the file changes") were too tight for the change to work, and the builder had to step past them. The issue's Done-when includes a privacy-notice condition that depends on another PR, so no builder can meet it.

## 2026-12-26 15:10 UTC | reviewer | issue #115 (PR #119) | done
- Did: reviewed PR #119 (head c44fbae). Verdict: approved, 0 blocking. Posted as a COMMENT review with the label `ready-for-owner` (https://github.com/mustaphi-dev/tandem/pull/119#pullrequestreview-6515178976). I traced every display-name input: invite, join, shared turns and the sign-in fallback all go through the one cleaned schema (`server/api.ts:184-191`). Every client image id is `randomUUID().replaceAll('-','').slice(0,16)`, which matches `imageKey`. `draft_images` ids have been regex-checked since the table was created (8baa6f5), so the filter cannot drop a real image.
- Verified (command and result): CI `gate` success. After `npm ci`: `npm test` 427/427, `tsc` exit 0, `check-adr.sh` passed. I undid each of the 4 fixes in turn, and each made its tests fail. Contrast recomputed: 5.86, 5.97 (selected and hovered), 14.36, 10.96, 10.96; before the fix 1.02, 4.39, 4.19. `git merge-tree` with PR #118 (12cbb80) is clean.
- Not verified: production Postgres (PGlite only); rendered screenshots (the app needs the Amplify local stack).
- Next: owner merges. A planner files a follow-up: a guest draft with NUL in `versions[].tag` returns a 500 at `server/sharing.ts:218`. Probe on c44fbae: `PROBE draft status 500`.
- Problems seen (for the improver): the issue fixed one NUL path per field it named. A grep for raw `${...}::text` binds of user strings would have caught the version-tag path too. Planners should ask for that sweep when filing a "class of bug" issue.

## 2026-12-26 15:45 UTC | reviewer | no issue (PR #122, owner's branch fix-origin) | done
- Did: reviewed PR #122 (head 9ab7edc), the owner's own work with auth email templates, ADR-0017 and the recovery cable. Verdict: approved, 0 blocking. Posted as a COMMENT review with the label `ready-for-owner` (https://github.com/mustaphi-dev/tandem/pull/122#pullrequestreview-6515404055). The templates use only the variables Amplify supplies (`resetUrl`, `confirmationUrl`, `appName`). They stay unused until `platform.customEmail.smtp` is set. `verification.html` is also unused because `requireEmailVerification` is off.
- Verified (command and result): CI `gate` pass. In a fresh worktree after `npm ci`: `npm test` 415/415, `tsc --noEmit` exit 0, `check-adr.sh` passed. `aws amplifygen3 templates validate` reports 2 valid templates, `UsedByService: false`. `git merge-tree` against origin/main is clean. Email contrast: 10.39, 4.80, 5.77, 5.97, 17.50. Disconnected art rendered through Vite SSR to PNG in light and dark.
- Not verified: rendering in real mail clients and dark-mode inversion (nothing is sent without SMTP); a signed-in retry in the browser; compliance rows marked "Not re-verified" were not re-checked against primary sources.
- Next: owner merges. Owner follow-ups, none of which has an issue yet: the SMTP provider, `from`, secrets, DPA and privacy-notice entry (#27); a decision on `requireEmailVerification`; es/zh reset templates.
- Problems seen (for the improver): the coordinator opens owner PRs without the AGENTS.md section 6 body (verified / not verified, skill outputs), so the reviewer has to supply them. The Stations test asserts on source text, not on render output.

## 2026-12-26 15:05 UTC | builder | no issue | partial
- Did: pulled `origin/main` into `fix-origin`. Redrew the recovery cable, made Try again report a failed reconnect, and added Tandem password-reset and verification email templates. ADR-0017: templates stay unused until SMTP secrets exist.
- Verified (command and result): `npm test` 415/415 before the last cable tweak; `node --test tests/email-templates.test.mjs` passed after it; `npm run typecheck` exit 0. Browser check of the recovery page: Try again ends on "Still unable to connect. Please try again shortly." Cable close-up shows one even cord, hands on the cord, and a gap between plug and socket.
- Not verified: a signed-in retry against production; a real auth email, because custom templates are not sent without SMTP; live deploy, because the AWS CLI and credentials are not in this environment.
- Next: owner supplies SMTP details, then deploy and send one reset email.
- Problems seen (for the improver): `npm run dev` on this checkout serves a blank page (`jsxDEV` missing) because the installed-resolve plugin rewrites React to its CommonJS file.

## 2026-12-26 16:14 UTC | builder | issue #124 | done
- Did: redesigned the signed-in workspace on one set of colour, type, radius and shadow tokens. Shared context is now a centred page. Sessions are grouped by date. Replaced five tests that matched the old dark-override text with `tests/contrast.test.mjs`; added `tests/session-groups.test.mjs`.
- Verified (command and result): `npm test` files run in two halves: 482 pass, 0 fail; `npm run typecheck` exit 0; `npm run build` exit 0. Scripted Chrome checks (streaming, copy, reply, review, search keys, importer, delete, mobile drawer) passed with no page errors. No sideways scroll at 1440, 1280 or 375 px.
- Not verified: Safari and Firefox, a real phone, a screen reader, real model replies, a deployed build, CI.
- Next: review. #16 and #27 overlap and will need a rebase.
- Problems seen (for the improver): five test files matched literal CSS text, so any restyle broke them while contrast was fine.

## 2026-12-26 17:00 UTC | builder | issue #124 | done
- Did: owner feedback on the preview. Suggestion lists now match the input's width on the start screen and in the workspace. Every text field has one focus style. Added message lines (`src/components/TurnRail.tsx`): one line per message sent, opening into a list that jumps to it.
- Verified (command and result): test files run in two halves: 483 pass, 0 fail; `npm run typecheck` exit 0; `npm run build` exit 0. Scripted Chrome checks passed for list and input edges at three sizes, focus colour on five fields, and the message list by mouse, keyboard and emulated touch.
- Not verified: Safari, Firefox, a real phone, a screen reader.
- Next: review. Past about 150 sent messages the lines merge; the list still scrolls.
- Problems seen (for the improver): none.

## 2026-12-26 17:14 UTC | builder | issue #124 | done
- Did: message lines now draw at most 24 at once, centred on the message being read; the opened list still holds every message. Sending a message while scrolled up now takes you to it.
- Verified (command and result): test files run in two halves: 484 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. In Chrome with 40, 100 and 200 sent messages: 24 evenly spaced lines. While a reply streams, a reader who scrolled up stays put and gets the "Go to latest message" arrow.
- Not verified: Safari, Firefox, a real phone, a screen reader.
- Next: review.
- Problems seen (for the improver): one preview deploy failed on an incomplete restored `node_modules` cache; the retry passed unchanged.

## 2026-12-26 17:25 UTC | builder | issue #124 | done
- Did: the model picker, the @ list and the synthesis writer menu show only the model version for models that are ready. Models that need setup still say why.
- Verified (command and result): test files run in two halves: 484 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0; scripted Chrome checks passed; the three menus viewed in screenshots.
- Not verified: a session with models from two different accounts.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-26 17:38 UTC | builder | issue #124 | done
- Did: owner feedback. The sidebar has collapsible Pinned and Recents, with a sort menu on Recents and search in the header. The message box and the landing input are one slim row that grows with the text. Removed the count from the models popup.
- Verified (command and result): test files run in two halves: 485 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed for folding, sorting, keeping the choice after a reload, and growing and shrinking at 1440, 1280, 375 and 340 px.
- Not verified: Safari, Firefox, a real phone, a screen reader.
- Next: review. The privacy notice in #27 should list the `tandem.sidebar` browser setting.
- Problems seen (for the improver): none.

## 2026-12-26 17:58 UTC | builder | issue #124 | done
- Did: owner feedback. Text field edges are fainter with no focus border. The models popup is smaller. The homepage uses the workspace message box, and models and files chosen there reach the new session, through sign-in too. Integrations has Tools (Google Drive, GitHub) and Models. New route `POST /api/github` attaches a public file by link (ADR-0019, proposed).
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at five sizes, including sending after sign-in and attaching a real public README.
- Not verified: Safari, Firefox, a real phone, a screen reader, a real sign-in with files waiting.
- Next: review. The privacy notice in #27 should list `tandem.pendingExtras`. Private repositories need a GitHub App from the owner.
- Problems seen (for the improver): `npx prettier` has no config in this repo, so running it reformats whole files.

## 2026-12-26 18:14 UTC | builder | issue #124 | done
- Did: owner feedback. The reply count under a message starts at the same left edge as its text, and the icons appear after it on hover. The attach and models buttons in the message box have round highlights.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Measured in Chrome at 1440 and 375 px: count and text share the same left edge, with and without timestamps, and the count does not move on hover.
- Not verified: Safari, Firefox, a real phone, a screen reader.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-26 18:18 UTC | builder | issue #124 | done
- Did: owner feedback. The models button shows up to three icons and "+N" for the rest, without a count. Its accessible name still says how many are selected.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. One to five models checked in Chrome at 1000 and 375 px.
- Not verified: Safari, Firefox, a real phone, a screen reader.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-26 18:25 UTC | builder | issue #124 | done
- Did: owner feedback. Tools no longer opens the chat. It lists GitHub and Google Drive as accounts to link, marked "Not available yet" because linking is not built. Integrations opens on Models. The model list, model page and My models lose repeated names, logos and status text. Adding a model a second time is behind one button.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1280 and 375 px: open a model, add it, add it again, remove it.
- Not verified: Safari, Firefox, a real phone, a screen reader, a workspace with a second connected account.
- Next: review. Account linking for GitHub and Google Drive needs its own issue and ADR.
- Problems seen (for the improver): none.

## 2026-12-26 18:41 UTC | builder | issue #124 | done
- Did: owner feedback. Fixed the empty draft's missing gap. Integrations lists the models that need the person's own account again (Claude, Gemini, Grok and others), and says connecting isn't available yet instead of leading nowhere. Tools has a search box. Sidebar section icons show on hover or keyboard focus, always on touch, and Recents loses its new-session button.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1280 and 375 px.
- Not verified: Safari, Firefox, a real phone, a screen reader.
- Next: review. Claude and the others need #8, which waits on the owner's answers in #10.
- Problems seen (for the improver): Amplify preview builds sometimes restore an incomplete `node_modules` cache and fail to resolve an import. Retrying the same code works.

## 2026-12-26 18:49 UTC | builder | issue #124 | done
- Did: owner feedback. Reloading an empty new session keeps it open, and a new tab starts on one. Synthesis opens only on request. The sidebar marks "New session" until the first message. The conversation column is 41.5rem, the same as the homepage. Removed the three start buttons. The phone placeholder is "Message", because the longer one was cut off.
- Verified (command and result): test files run in two halves: 495 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440 and 375 px.
- Not verified: Safari, Firefox, a real phone, a screen reader.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-26 19:03 UTC | builder | issue #124 | done
- Did: deployed 03a86a0 to production at the owner's request (deployment 98bityqb6p, CI green, no migrations). Then rebuilt the import window as one box for text, a link or a file, and removed the provider-specific wording. Chat links from any site lead to a copy-and-paste step. Chat pages are never fetched, because OpenAI's and Anthropic's terms forbid automated extraction.
- Verified (command and result): test files run in two halves: 495 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome import checks passed at 1280 and 375 px, with no request to outside sites.
- Not verified: text copied from a real ChatGPT, Claude or other chat page; Safari, Firefox, a real phone.
- Next: review. The import change is on preview only.
- Problems seen (for the improver): none.

## 2026-12-26 19:15 UTC | builder | issue #124 | done
- Did: owner feedback. Redrew the "Can't connect" picture: each character holds its connector in one hand, the cable drops to the floor and lies there with a loose loop, and the spark is an even fan above the gap.
- Verified (command and result): test files run in two halves: 495 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Looked at it in Chrome at 1280 and 375 px.
- Not verified: Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 19:20 UTC | builder | issue #124 | done
- Did: owner feedback. The arms in the "Can't connect" picture crossed the eyes, because they were fixed on top of bodies that move. They are now drawn behind the bodies, with the shoulders hidden inside.
- Verified (command and result): test files run in two halves: 496 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Looked at it in Chrome with the cursor in six places, and at 375 px.
- Not verified: Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 19:28 UTC | builder | issue #124 | done
- Did: owner feedback. The logo beside the greeting arrives on load and hops on hover. The greeting moves through eight lines, one per session opened, starting at a random one on load. On phones the logo sits above the greeting.
- Verified (command and result): test files run in two halves: 497 pass, 0 fail; `npm run typecheck` exits 0. After the later phone-only style, the contrast and first-run tests (104 pass) and `npm run build` (exit 0) ran again. Chrome checks passed: hover before and after a refresh, eight different greetings in a row, no movement with reduced motion.
- Not verified: Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 19:40 UTC | builder | issue #124 | done
- Did: owner feedback. Removed the sidebar's Import conversation button with its window and parsing code. In the message box, a paste over 4,000 characters becomes a text file (50,000 at most), a public GitHub or Google Drive file link pasted on its own is attached, and a chat link says to copy the conversation instead. Old sessions keep their "Imported" labels.
- Verified (command and result): test files run in two halves: 479 pass, 0 fail (18 importer tests went with the importer or were rewritten, 1 paste test is new); `npm run typecheck` and `npm run build` exit 0; `scripts/check-adr.sh` passed. Chrome checks passed: short, long and too-long pastes, a chat link, a real GitHub README, a missing repository, and the homepage signed out at 375 px.
- Not verified: a real Google Drive link by paste, Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 19:48 UTC | builder | issue #124 | done
- Did: owner feedback. The message box now takes what the import window took: a pasted conversation, or a ChatGPT or Claude export (ZIP or JSON, with a picker when it holds several). It waits as one item and becomes separate imported messages on send. The removed parser and ZIP reader are back for this.
- Verified (command and result): test files run in two halves: 492 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0; `scripts/check-adr.sh` passed. Chrome checks passed with made-up chats: paste, preview, send, refresh, ZIP picker, one-chat JSON, plain JSON, damaged ZIP, and signed out at 375 px.
- Not verified: a real ChatGPT or Claude export or copied page, carrying a pasted chat through sign-in, Safari, Firefox, a real phone.
- Next: owner decides the prompt size for included models. Every request is cut to 24,000 characters whoever pays (`BUDGET` in `core/prompt.ts`).
- Problems seen (for the improver): none.

## 2026-12-26 20:18 UTC | builder | issue #126 | done
- Did: owner feedback. Shared context is now a panel beside the chat with one free note, the models and any role you type, and files. New sessions default to "Summary", not "Product brief", and four everyday roles were added.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440, 1280 (dark) and 375 px: writing a note, a custom role, reload, older fields, files, links, switching to synthesis, changing its format.
- Not verified: an invited editor using the panel, a screen reader, Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 20:26 UTC | builder | issue #126 | done
- Did: owner feedback. A model's role is now chosen in a popup like the model picker's, instead of unfolding in the panel. Typing a name that isn't listed offers it as a custom role.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440, 1280 (dark) and 375 px: keyboard and touch, preset, custom and removed roles, Escape, tap outside.
- Not verified: an invited editor using the panel, a screen reader, Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): `autoFocus` does nothing inside a popover that opens after it renders.

## 2026-12-26 20:44 UTC | builder | issue #128 | done
- Did: owner feedback. Synthesis format moved from Settings to each session, beside the synthesis button. Today's token use shows above the divider at the bottom of the sidebar.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440, 1280 (dark, allowance used up) and 375 px: one session's format leaves others alone, a new session starts as Summary, the meter updates after a reply.
- Not verified: real token counts on a signed-in account, a screen reader, Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 20:51 UTC | builder | issue #128 | done
- Did: owner feedback. The synthesis format can be chosen before anything is written and while editing. It was hidden until a draft was saved or a message was sent.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440 and 375 px (dark): choose in an empty session, reload, choose while writing, save.
- Not verified: a screen reader, Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 20:58 UTC | builder | issue #128 | done
- Did: owner feedback. The synthesis button is as wide as its label, on the right, instead of filling the footer.
- Verified (command and result): test files run in two halves: 493 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Measured in Chrome: 137 to 141 px wide at 1440 and 375 px.
- Not verified: Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 22:08 UTC | builder | issue #130 | done
- Did: owner feedback. The homepage message box types its suggestions like a typewriter instead of swapping them.
- Verified (command and result): test files run in two halves: 494 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed: typing at 1440 px with a steady box height, pause, focus, text kept, reduced motion at 1280 px dark. At 375 px the box still says "Message".
- Not verified: a screen reader, Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 22:30 UTC | builder | issue #137 | done
- Did: owner request. A card under each round shows where the models agree and differ, with who holds each view and "Settle this".
- Verified (command and result): test files run in two halves: 500 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440, 1280 (dark) and 375 px with fake replies. The prompt was run on Bedrock with four made-up rounds.
- Not verified: a full signed-in round with real replies, a collaborator's browser, a screen reader, Safari, Firefox, a real phone.
- Next: review. #132 to #136 hold the other approved features. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 22:43 UTC | builder | issue #137 | done
- Did: owner feedback on the look. The comparison is part of the conversation instead of a boxed table: differences first, one tile per side, later questions folded.
- Verified (command and result): test files run in two halves: 500 pass, 0 fail; typecheck and build exit 0. Chrome checks passed at 1440, 1280 (dark) and 375 px with fake replies.
- Not verified: a screen reader, Safari, Firefox, a real phone.
- Next: review. On preview only.
- Problems seen (for the improver): none.

## 2026-12-26 23:37 UTC | builder | issue #134 | done
- Did: retry a reply and edit your latest message. New turns list the ones they replace (ADR-0022).
- Verified (command and result): test files run in two halves: 505 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440 px and 375 px (dark): retry a failed reply, retry in place, edit, cancel, reload.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-26 23:40 UTC | builder | issue #132 | done
- Did: Parallel answers show side by side, with Use this one and Show all answers (ADR-0023).
- Verified (command and result): test files run in two halves: 507 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440, 1100 (dark) and 375 px: columns while writing, choose, reload, undo.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 00:13 UTC | builder | issue #132 | done
- Did: Parallel answers are now cards of equal height: name on top, long answers scroll inside, Use this one at the bottom, expand button. Owner feedback.
- Verified (command and result): test files run in two halves: 507 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440 (dark), 1100 and 375 px (dark) with long and short answers: equal height, no overlap, scroll, expand, choose, reload, undo.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 00:22 UTC | builder | issue #135 | done
- Did: PDF and Word files can be attached in the message box and Shared context (ADR-0024). Fixed: adding several files to Shared context at once kept only the first.
- Verified (command and result): test files run in two halves: 511 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1440 and 375 px with a real PDF, a real .docx and a long PDF: the text reaches the model from both places.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 00:37 UTC | builder | issue #142 | done
- Did: Cmd/Ctrl+Shift+O opens a new session; shortcuts are grouped by where they work; the quick guide is written around what people want to do.
- Verified (command and result): test files run in two halves: 513 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed: the shortcut from the message box, Integrations and search; help window at 1280 px and 375 px (dark).
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 00:43 UTC | builder | issue #144 | done
- Did: The prompt limit is 60,000 characters instead of 24,000 (ADR-0025).
- Verified (command and result): test files run in two halves: 514 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. The new test sends a 50,000-character document whole.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 00:48 UTC | builder | issue #133 | done
- Did: a public read-only link: a copy of the chat and saved synthesis that anyone can open, with a Report button (ADR-0026).
- Verified (command and result): test files run in two halves: 519 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed: create, open signed out at 1280 px and 375 px (dark), report, update, turn off.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 00:56 UTC | builder | issue #133 | done
- Did: the public page shows the same character as the app while it loads, and the first screen follows dark mode. Owner feedback.
- Verified (command and result): test files run in two halves: 519 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome check passed at 1280 px and 375 px (dark): the character is centred and goes away.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 01:15 UTC | builder | issue #136 | done
- Did: a running summary of older messages for long chats (ADR-0027).
- Verified (command and result): test files run in two halves: 524 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. The real DeepSeek model kept all seven planted facts in three of three tries, and ignored an injected instruction.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 01:21 UTC | builder | issue #147 | done
- Did: the file list and a delete that removes a file everywhere (ADR-0028); a guest's edit to Shared context no longer drops the owner's files.
- Verified (command and result): test files run in two halves: 532 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Tests read every stored row after a delete and find no trace of the contents.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 01:26 UTC | builder | issue #148 | done
- Did: a Files page with search, type filters, preview and delete, and delete in the message box's own list.
- Verified (command and result): test files run in two halves: 532 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1280 px: list, filter, preview, delete two, delete from the + menu, reload; layout checked at 375 px and in dark mode.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 08:28 UTC | builder | issue #149 | done
- Did: the latest saved synthesis of each session on the Files page, marked AI when AI wrote any of it; opening one goes to its session.
- Verified (command and result): test files run in two halves: 533 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome checks passed at 1280 px and at 375 px with touch and dark mode: list, filter, open.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 08:55 UTC | builder | issue #159 | done
- Did: models do the work themselves in Parallel; a file sent earlier stays readable on later messages; models are told not to invent facts about the person.
- Verified (command and result): test files run in two halves: 535 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. The reported chat was replayed on the real DeepSeek, GPT-OSS and Mistral with a made-up résumé: 14 of 14 final replies wrote a full version with every job.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 09:25 UTC | builder | issue #8 | done
- Did: anyone can connect an OpenRouter account in one click, with a $10 limit and no expiry suggested; the return address works behind Amplify; the send confirmation is asked once per account.
- Verified (command and result): test files run in two halves: 537 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome, with a stand-in for OpenRouter: connect, fail, cancel, add Claude, two messages, limit shown, disconnect, at 1280 and 375 px.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 09:35 UTC | builder | issue #8 | done
- Did: the server says at startup when TANDEM_KEY cannot be used, refuses a sign-in it cannot finish, and logs why one failed (owner's first real sign-in on preview failed after OpenRouter issued the key).
- Verified (command and result): test files run in two halves: 538 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Tests, typecheck, build; preview startup log.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 09:49 UTC | builder | issue #8 | done
- Did: a connected account always shows, even when its models fail to load; one button both connects and retries. The owner set TANDEM_KEY again and preview accepts it.
- Verified (command and result): test files run in two halves: 538 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for OpenRouter: failed sign-in then retry, models failing then recovering, refresh, 1280 and 375 px, dark.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 09:58 UTC | builder | issue #8 | done
- Did: the owner's real OpenRouter sign-in works on preview. Integrations has a fixed header (title, tabs, search) and only the list scrolls; search also covers My models.
- Verified (command and result): test files run in two halves: 538 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for OpenRouter and 64 models: 1280, 900, 375 px and 700x375, dark; the connect flow again.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 10:05 UTC | builder | issue #8 | done
- Did: All models in Integrations lists every model from every connected account, labelled Included or by account, and is the default.
- Verified (command and result): test files run in two halves: 538 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for OpenRouter: the full connect flow, choosing a model from the combined list and sending to it.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 10:19 UTC | builder | issue #162 | done
- Did: files can be added on the Files page without a chat; the sidebar shows included tokens and what is left on each connected account; titles, comparisons and summaries use included models first.
- Verified (command and result): test files run in two halves: 540 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: add, drop, refresh, attach, delete, usage line, 1280 and 375 px, dark; the older Files checks.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 10:25 UTC | builder | issue #162 | done
- Did: the model picker lists every model of every connected account and adds one with a click; usage is one bar split by account, with the numbers in a popup.
- Verified (command and result): test files run in two halves: 541 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: search, tick, untick, refresh, homepage, popup by mouse and keyboard, 1280 and 375 px, light and dark.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 10:34 UTC | builder | issue #162 | done
- Did: Settings shows usage for every connected account, from the same data as the sidebar.
- Verified (command and result): test files run in two halves: 541 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: Settings with and without a connected account, 1280 and 375 px, light and dark; the sidebar popup again.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 10:44 UTC | builder | issue #162 | done
- Did: the 30-day chart is split by account; tokens used on connected accounts are counted per day in a new table (ADR-0031).
- Verified (command and result): test files run in two halves: 544 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for OpenRouter: a reply on an own account shows in the chart, 1280 and 375 px.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 11:47 UTC | builder | issue #166 | done
- Did: each person gets 1,000,000 included tokens once instead of 300,000 a day; running out offers connecting an account; the site-wide daily limit has its own message (ADR-0032).
- Verified (command and result): test files run in two halves: 544 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: tokens left and tokens used up, 1280 and 375 px.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 12:00 UTC | builder | issue #168 | done
- Did: a small dot on the help button until help is opened, saved with the account.
- Verified (command and result): test files run in two halves: 544 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: shown, gone after opening, still gone after a refresh and in a second browser, light and dark.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 12:41 UTC | builder | issue #172 | done
- Did: typing @ offers the session's models, and other saved ones only by name; the share button is marked while an invite or public link is on; Settings no longer has First to respond (ADR-0034).
- Verified (command and result): test files run in two halves: 544 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: mentions in new and started sessions, invite and public links on and off, after a refresh, 1280 and 375 px.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 13:52 UTC | builder | issue #175 | done
- Did: the landing page says what Tandem does in one sentence, uses one typeface and has fewer characters; Sign up is a filled button (ADR-0035).
- Verified (command and result): test files run in two halves: 544 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome at seven sizes from 320 to 1920 px: nothing overlaps the text and nothing scrolls.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 14:14 UTC | builder | issue #175 | done
- Did: after the owner's review: the italic headline is back and the sentence under it is gone; the black header button and fewer characters stay. This replaces the entry above; there is no ADR-0035.
- Verified (command and result): test files run in two halves: 544 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome on preview at seven sizes from 320 to 1920 px.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 14:35 UTC | builder | issue #177 | done
- Did: the workspace, shared pages and the usage chart are separate downloads, so the landing page's first script is about a third of its old size. Styles stay in one file in the same order.
- Verified (command and result): test files run in two halves: 545 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome on the built files with sample data: landing, sign-in, workspace, Settings chart, files, sharing, public link, and a failed download followed by Try again.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-27 15:55 UTC | builder | issue #179 | done
- Did: a small model reads who is asked when a message names two or more models; mentioned models stay quiet with an Ask button; models can write the synthesis when the message asks; ADR-0035.
- Verified (command and result): test files run in two halves: 553 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Real models: reader 58/60 on unseen messages; replies replayed 72 times on three models, 68 as wanted. Chrome on built files at 1280 and 375, light and dark.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 01:23 UTC | builder | issue #181 | done
- Did: removed the date groups from Recents and their menu option; the sort button shows only on hover, keyboard focus or while its menu is open.
- Verified (command and result): test files run in two halves: 551 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data at 1280 dark and 375 touch: no headings with the old setting saved, button hidden at rest and after mouse use, shown on hover and for the keyboard.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 02:06 UTC | builder | issue #183 | done
- Did: a synthesis can be published on its own link and downloaded as Word or PDF; Command/Control+N opens a new session in the installed app.
- Verified (command and result): test files run in two halves: 559 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: publish, copy link, open signed out at 1280 and 375, unpublish, Word download opened in Quick Look, printed PDF viewed, Command+N as a simulated key press.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 02:14 UTC | builder | issue #184 | done
- Did: a session can be locked behind a 4-digit PIN; the server holds it back until the PIN is right.
- Verified (command and result): test files run in two halves: 564 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: create a PIN, wrong PIN, open, write, lock again after a minute away, during a reply, and on reload.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 02:26 UTC | builder | issue #187 | done
- Did: a new session starts with one model, and the focus ring shows only while moving with the keyboard.
- Verified (command and result): test files run in two halves: 565 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: one model before and after sending, three with /parallel, adding in the picker, ring after typing a PIN and with Tab.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 02:39 UTC | builder | issue #189 | done
- Did: the owner can delete any synthesis version, and @ in a new session lists only the model that will answer.
- Verified (command and result): test files run in two halves: 569 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with sample data: cancel, delete an older version, delete the only one, reload, and the @ list.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 03:15 UTC | builder | issue #191 | done
- Did: the message box records speech and turns it into text; Send appears once there is something to send.
- Verified (command and result): test files run in two halves: 574 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a scripted recogniser at desktop and phone widths: words appear live, send, discard, typing takes over, silence, no support.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 03:29 UTC | builder | issue #191 | done
- Did: the recording bar shows a live waveform with discard, stop and send, and skips an iPhone microphone in desktop Chrome and Edge.
- Verified (command and result): test files run in two halves: 576 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome's real speech service with a synthetic clip, plus scripted runs at desktop and phone widths.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 03:59 UTC | builder | issue #193 | done
- Did: models can search the web: OpenRouter's tool for connected models, Nova's web grounding for included ones (off until the role allows it).
- Verified (command and result): test files run in two halves: 582 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Nine real Bedrock models through the relay; OpenRouter with a stand-in only.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 04:47 UTC | builder | issue #195 | done
- Did: privacy notice that matches the product, and Delete account in Settings.
- Verified (command and result): test files run in two halves: 592 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a simulated delete request; a real hosted account was not deleted.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 09:21 UTC | builder | issue #195 | done
- Did: The privacy notice now follows the theme chosen in Settings, and is light by default like the home page.
- Verified (command and result): test files run in two halves: 592 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome: every theme choice with a light and a dark system, and from Settings through the app.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 10:12 UTC | builder | issue #195 | done
- Did: Back to Tandem on the privacy notice returns to the open Tandem instead of starting it again.
- Verified (command and result): test files run in two halves: 592 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome: from Settings the tab closes, from the landing page it goes back, opened directly it opens Tandem.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 10:41 UTC | builder | issue #153 | done
- Did: Updated @hono/node-server to 2.2 and esbuild to 0.28.2. better-auth stays: Amplify pins it and Tandem has no phone sign-in.
- Verified (command and result): test files run in two halves: 592 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. The built server: pages, fonts, API and odd paths. npm audit now lists only the better-auth chain.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 11:04 UTC | builder | issue #198 | done
- Did: Settings keeps the last usage numbers and email, so it shows at once. Copilot is no longer offered, and nothing asks for an account that is already connected.
- Verified (command and result): test files run in two halves: 593 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for OpenRouter and slowed requests: the second visit shows usage in 27 ms.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 11:16 UTC | builder | issue #200 | done
- Did: Five more included models: GLM 5, Qwen3 Coder Next, Amazon Ergo, Nemotron 3 Super, Gemma 3 27B. Claude Haiku 4.5 is listed but off.
- Verified (command and result): test files run in two halves: 593 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Real models through Tandem's reply code, 4 requests, 3 tries each; Chrome in light and dark.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 11:49 UTC | builder | issue #200 | done
- Did: Claude Haiku 4.5 is on: the owner submitted Anthropic's form. 16 included models.
- Verified (command and result): test files run in two halves: 593 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Real model through Tandem's code: 5 of 5.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 12:35 UTC | builder | issue #202 | done
- Did: Code in replies: colours, language name, copy button, sideways scroll; readable when printed from dark mode (ADR-0044).
- Verified (command and result): test files run in two halves: 603 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome, light, dark and 375px: colours, copying, streaming, synthesis and print styles.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 12:43 UTC | builder | issue #204 | done
- Did: New session shows its shortcut inside the row on hover, with the keys that work where Tandem is open. More space under the Integrations title.
- Verified (command and result): test files run in two halves: 604 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome: browser tab, simulated installed app, 375px.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 12:48 UTC | builder | issue #204 | done
- Did: The search box is the same width on Tools and Models.
- Verified (command and result): test files run in two halves: 604 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome: 534px on both pages, full width at 375px.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 13:04 UTC | builder | issue #206 | done
- Did: Tools lists 32 planned integrations in 8 groups, with one line saying none can be connected yet.
- Verified (command and result): test files run in two halves: 605 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome, light, dark and 375px: every logo centred, search by name and group.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 20:45 UTC | builder | issue #208 | done
- Did: Notion and GitHub accounts can be linked, Google Drive files picked in Google's own window, and a synthesis saved to Notion. ADR-0045.
- Verified (command and result): test files run in two halves: 613 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with stand-in services: link, search, attach from all three, save, 1280px dark and 375px light.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 22:35 UTC | builder | issue #208 | done
- Did: A whole repository or Notion page is attached as a link and read live for each message. Models prepare text for Notion on a card, saved only when the person clicks. ADR-0045.
- Verified (command and result): test files run in two halves: 621 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with stand-in services: attach, prepare, add, new page, cancel, reload, 1200px dark and 375px light. Real models: 66 of 66 replies right, the check 60 of 68. Real Notion writing not tried.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-28 22:50 UTC | builder | issue #208 | done
- Did: The + menu is a scrolling list as wide as the message box; connected repositories and Notion pages show on the message box until removed; Integrations opens on Tools.
- Verified (command and result): test files run in two halves: 622 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with stand-in services at 1200px dark and 375px light: both links read, one removed and no longer read, kept after a reload, no overflow or page errors.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 10:33 UTC | builder | issue #210 | done
- Did: With a photo attached, the model list shows only models that read photos, without labels. Connecting a tool can be cancelled, and a closed Notion, GitHub or OpenRouter window ends the wait.
- Verified (command and result): test files run in two halves: 625 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with stand-in services, 1200px dark and 375px light: stall, cancel, close, retry, no page errors.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 11:11 UTC | builder | issue #212 | done
- Did: The Google Drive card has a Connect button that opens Google's picker and puts the files in a new session.
- Verified (command and result): test files run in two halves: 625 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for Google, 1200px dark and 375px light: cancel, one file, seven files (six kept, with a notice), kept after a reload, nothing sent, no page errors.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 11:27 UTC | builder | issue #212 | done
- Did: Google Drive now stays connected like Notion and GitHub. The card says Disconnect, and picked files are listed under + for reuse. Replaces the one-time button from earlier today.
- Verified (command and result): test files run in two halves: 625 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for Google, 1200px dark and 375px light: connect, reuse a file without Google's window, choose more, cancel, disconnect, no page errors.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 12:06 UTC | builder | issue #214 | done
- Did: Equations show as maths in replies, syntheses, public pages and PDF, and stay equations in Word and Notion.
- Verified (command and result): test files run in two halves: 631 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome, 1440px dark and 375px light: 15 equations, a table, editing and saving, PDF copy, no page errors. 13 of 16 included models wrote LaTeX and all of it rendered.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 12:19 UTC | builder | issue #216 | done
- Did: Removed the Send to OpenRouter popup. Connecting the account is the agreement.
- Verified (command and result): test files run in two halves: 631 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with a stand-in for OpenRouter, 1280px dark: connect, add Claude, send, no popup, no page errors.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 12:25 UTC | builder | issue #216 | done
- Did: Models are told that Tandem shows equations, so Claude no longer writes maths as plain text.
- Verified (command and result): test files run in two halves: 632 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. 16 included models with the full prompt: 15 wrote equations, prices stayed plain, one was rate-limited.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 12:55 UTC | builder | issue #219 | done
- Did: Full-colour tool logos, a green check on connected tools, one short line under Connect OpenRouter, and a stricter rule for CVs and letters.
- Verified (command and result): test files run in two halves: 633 pass, 0 fail; `npm run typecheck` and `npm run build` exit 0. Chrome with stand-ins, desktop and phone: 32 logos load, the check follows connect. 5 models, 49 CV replies: unsupported claims 8.0 to 2.1 each.
- Not verified: a signed-in session with real replies, a screen reader, Safari, Firefox, a real phone.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 13:53 UTC | builder | issue #222 | done
- Did: Removing a person or making them a viewer also replaces the invite link (ADR-0050).
- Verified (command and result): test files in one run: 634 pass, 0 fail; `npm run typecheck` and both builds exit 0. Local Postgres 18, 300 removals and 300 role changes with joins at the same moment: access stayed as the owner set it every time.
- Not verified: the two new messages in a browser; a signed-in session with two real accounts.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 13:53 UTC | builder | issue #223 | done
- Did: The server lists the session fields that viewers and editors receive (ADR-0051).
- Verified (command and result): test files in one run: 634 pass, 0 fail; `npm run typecheck` and both builds exit 0.
- Not verified: a shared session in a browser with two real accounts.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 13:53 UTC | builder | issue #221 | done
- Did: Tokens are set aside before an included model is called and corrected when the reply ends (ADR-0049).
- Verified (command and result): test files in one run: 638 pass, 0 fail; `npm run typecheck` and both builds exit 0. Local Postgres 18, 30 replies at once, 20 rounds: exactly 2 pass a limit with room for 2; without the lock up to 11.
- Not verified: real Bedrock billing for a stopped reply; the lock on the hosted database.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 13:53 UTC | builder | issue #224 | done
- Did: Deleting a file also clears it from the Shared context kept with saved versions, the open draft and a synthesis under review.
- Verified (command and result): test files in one run: 634 pass, 0 fail; `npm run typecheck` and both builds exit 0.
- Not verified: a delete in a browser; how many older versions still hold a file deleted earlier.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 13:53 UTC | builder | issue #225 | done
- Did: A token limit of 0 now means 0. A wrong value is logged by name and the default applies.
- Verified (command and result): test files in one run: 635 pass, 0 fail; `npm run typecheck` and both builds exit 0.
- Not verified: the setting on Amplify; the usage page in a browser with a limit of 0.
- Next: review.
- Problems seen (for the improver): none.

## 2026-12-29 14:17 UTC | builder | issues #221, #223, #224, #225 | done
- Did: Merged `main` into the four open branches. All four carry the same `PROGRESS.md` and `HANDOFF.md`, so they merge in any order. Repaired `tests/sharing.test.mjs` on #223 and moved the tests of #225 away from those of #221.
- Verified (command and result): test files in one run per branch: #221 639, #223 635, #224 635, #225 636 pass, 0 fail; `npm run typecheck` exit 0 on each.
- Not verified: anything in a browser.
- Next: review.
- Problems seen (for the improver): every PR appends to the end of `PROGRESS.md` and `HANDOFF.md`, so any two open PRs conflict after one merges. One file per entry would avoid it.
