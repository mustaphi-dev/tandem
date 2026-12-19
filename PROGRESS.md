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
