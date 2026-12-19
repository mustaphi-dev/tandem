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

## 2026-12-19 15:09 UTC | reviewer | issue #48 (PR #53) | done
- Did: reviewed PR #53 (session titles) at 03f0c4b. Verdict: changes requested, 1 blocking item. The "is saved" test at `tests/session-title.test.mjs:121-132` passes with the save at `src/store.ts:627` removed, because the writer's 350 ms debounce keeps the reply's queued save holding the session. Should fix: no test for format-character stripping; the 60-character cut can split an emoji; a multi-line `<think>` block gives the title "think". Labelled `changes-requested`. Review: https://github.com/mustaphi-dev/tandem/pull/53#pullrequestreview-6424392824
- Verified (command and result): `npm ci && npm test` 213/213; `npx tsc --noEmit` exit 0; `bash scripts/check-adr.sh origin/main` passed; CI gate success. Breaks: save removed gives 18 pass 0 fail; `\p{Cf}` removed gives 18 pass 0 fail; a stronger save test passes on 03f0c4b and fails with the save removed (18 pass 1 fail). Ran hostile `cleanTitle` inputs (injection, RTL, zero-width, long, newlines, HTML, Markdown links). OpenRouter `:free` limits fetched from openrouter.ai/docs/api/reference/limits.
- Not verified: a real model title for the ADE question (no provider); two real tabs (traced in code only); whether any model streams `<think>` in content.
- Next: builder fixes the save test; planner or owner decides on a product-wide AI Act ADR (`eu-law.md:70`; `docs/decisions/` is outside #48's Files); #55 rebases after #53 (adjacent hunk in `begin`).
- Problems seen (for the improver): `eu-law.md:70` requires an AI Act ADR for every AI feature, but `check-adr.sh` and planner issues do not enforce it, and the skill makes only areas A to C blocking. CI does not run `npm run typecheck`.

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
