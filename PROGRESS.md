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
