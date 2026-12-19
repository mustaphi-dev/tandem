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

## 2026-12-19 14:30 UTC | builder | issue #34 | done
- Did: docs-only fixes from the PR #35 review: ADR-0007 records #25's exact `DELETE /api/account` exemption (retry after `auth_failed`), that `deleteAccount` never deletes `deleted_users` and #35 merges before #32, the corrected `/api/search` and `/api/drive` cost and failure text, and the token-lifetime paragraph moved into Context. Rewrote the PR body. No code changed.
- Verified (command and result): `npm test` 195 pass 0 fail; `bash scripts/check-adr.sh origin/main` "ADR check passed".
- Not verified: deployed JWT lifetime; real Postgres.
- Next: coordinator re-review; owner accepts ADR-0007.
- Problems seen (for the improver): the ADR promised a retry the middleware refuses; when a check sits in front of every route, the ADR should name which routes must stay reachable.

## 2026-12-19 14:23 UTC | reviewer | issue #36 | done
- Did: reviewed PR #38 at 45794e9 (sign-ins last one day). Posted COMMENT review "Verdict: changes requested" (review 6424165182) and added the label `changes-requested`. Blocking: `src/account.ts:41` compares against the device clock, so a clock running a day or more fast locks the user out for good. Fix: use the JWT `iat` (server time) as now. Should fix: ADR-0008:85-87 overstates how an open tab signs out. Nits: the fake revoke in the tests lets a dropped `await` pass; ADR-0008 SIGNED_OUT wording.
- Verified (command and result): `npm ci` exit 0; `npm test` 195/195 pass; `npm run typecheck` exit 0; `bash scripts/check-adr.sh origin/main` "ADR check passed". Mutations: `if (false)` 2 tests fail; rethrow in catch 1 fails; `await`→`void` on revoke 0 fail (survives). Ran a sketch of the server-clock fix against a fake: fresh kept true, day-old ended true. API shapes and createdAt normalisation checked in node_modules (auth-js types.d.mts:282-312, helpers.mjs:2402, BackendAuthClient.mjs:2786).
- Not verified: live backend (list-sessions from the hosted service, revoke-current leading to the sign-in page, real exp - iat). No dev sign-in.
- Next: builder fixes the blocking item and the ADR wording on #38; reviewer re-checks.
- Problems seen (for the improver): the `needs-rebase` label and bot comments fire when a non-main branch (`agent/reviewer-log-35`) touches PROGRESS.md. #38 already contains origin/main.

## 2026-12-19 14:34 UTC | reviewer | issue #36 | done
- Did: re-reviewed PR #38 at 9400517. My findings 1-4 are fixed (age now uses the server-set JWT iat; ADR wording; the fake revoke awaits; SIGNED_OUT wording). Posted COMMENT review "Verdict: approve" (review 6424213547). Swapped `changes-requested` for `ready-for-owner`. The `needs-rebase` label is valid: #35 merged and HANDOFF.md/PROGRESS.md conflict.
- Verified (command and result): `npm test` 200/200; `npm run typecheck` exit 0; `check-adr.sh` passed. Scratch merge with origin/main (e7c1848), keeping main's log files: `npm test` 206/206, tsc exit 0. Breaks: await→void fails 3 tests; Date.now() as now fails 5; no re-mint fails 3; >= to > fails 3.
- Not verified: live backend (list-sessions shape, iat on real tokens, revoke leading to the sign-in page, exp - iat). No dev sign-in.
- Next: builder rebases #38 (log files only). Nit: ADR-0008:134 should make the preview check confirm iat is present. Owner runs the preview checks.
- Problems seen (for the improver): none new.
