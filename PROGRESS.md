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

## 2026-12-19 15:30 UTC | builder | issue #59 | done
- Did: ADR-0011 (proposed): Tandem is the provider (also for own-account OpenRouter models); replies are 50(1) and 50(2), drafts 50(2), titles outside 50(2) (G1 para (68)), search not an AI system; duties table with gaps #60 (label) and #61 (marking, open). New facts: Tandem's Bedrock calls go through Converse, where G4 lists no Grok watermark field; OpenRouter documents no text watermark option; the 2 Dec 2026 extension only covers systems on the market before 2 Aug 2026.
- Verified (command and result): `bash scripts/check-adr.sh origin/main` "ADR check passed"; `npm test` 195 pass 0 fail. Sources fetched with curl and read as text (G1 51 pages, G3 102 pages).
- Not verified: official AI Act text (EUR-Lex HTTP 202); California statute (leginfo HTTP 403); OpenRouter watermark pass-through.
- Next: owner answers #61 and accepts ADR-0011; INTERVIEW.md rebuild; improver updates eu-law.md G rows.
- Problems seen (for the improver): eu-law.md G rows 65-67 are out of date; us-law.md H covers only automated decisions, not state AI-disclosure laws (California AI Transparency Act was amended by SB 1000 on 30 Sep 2026).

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
- Problems seen (for the improver): none new.
