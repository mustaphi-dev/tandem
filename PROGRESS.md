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

## 2026-12-19 14:29 UTC | planner | issue #42, #43 | done
- Did: Owner asked to keep track of deletions for fraud investigation and approved the shape. Created #42 (`blocked`, `lane:backend`; blocked by PR #32): `deleteAccount` writes one `tandem.deletion_records` row in the same transaction as the deletes. The row holds an HMAC-SHA256 email hash (`TANDEM_EMAIL_HASH_KEY`), `signed_up` from `admin.getUser`, the deletion date, and usage totals. It is kept 12 months, and the purge is called from #29's sweep. `tandem.holds` (keyed by email hash) is set and cleared by the owner with SQL; `skipHeld` pauses the sweep. Also ADR-0009 and a migration. Created #43 (`owner-decision`): flag or limit returning emails at sign-up. should-we-build-this verdict: NEEDS EVIDENCE. Commented on #19 (Q13-Q16: key setup, choices to confirm, `getUser` and `db query` checks), #20 (notice sentence and a separate right-to-object statement), #25 (dialog line if #42 merges first), #29 (now blocked by #42, Done when additions) and #30 (the Lambda needs the key).
- Verified (command and result): `gh api repos/mustaphi-dev/tandem/pulls/N/files` for open PRs #16, #17, #22, #26, #27, #31, #32, #33, #35, #37, #38, #39. #42's files overlap only #32 (`server/deletion.ts`, `tests/account-deletion.test.mjs`), hence `blocked`. `ServerAdmin.getUser` returns `email` and `createdAt` (`@aws-amplifygen3/auth-js` 1.0.0 `dist/server.d.mts:215-230,338`). Sign-up is client-only (`src/components/AuthPage.tsx:85`), and no server sign-up hook is documented. `aws amplifygen3 var set help` (`--secret` reads stdin; scope ALL/BACKEND) and `aws amplifygen3 db query help` exist. Read GDPR recitals 26 and 47, Arts 13, 17 and 21 (gdpr-info.eu), ICO LIA guidance, and Google's retention page.
- Not verified: CCPA §1798.105(d) wording (leginfo returned 403). Whether the access token carries `email`. Whether `db query` can write to the RLS-locked `tandem` schema in production. Whether the server role may call `get-user`.
- Next: merge #35, then #32. Then a builder on #42, then #29, then #30. The owner answers #19 Q13-Q16 and #43.
- Problems seen (for the improver): planner step 5 asks for a spec in `docs/specs/` before build issues. As with #34 and #36, the design went in the issue body instead, because the owner had already approved the shape. Chains of "whichever merges second adds X" keep coming up. This run used an explicit blocker (#29 blocked by #42) instead.
