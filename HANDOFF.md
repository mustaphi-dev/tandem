# Handoff: issue #9

Branch: `agent/9-account-limits`
Last updated: 2026-12-19 10:29 UTC by builder (Claude Code)

## State

done (PR open, waiting for review)

## Done so far

- `GET /api/accounts/:id/limits` in `server/api.ts`: owner-scoped `loadKey`, calls OpenRouter
  `GET /api/v1/key` with a 10 s timeout and `redirect: 'error'`, returns
  `{ limit, limitRemaining, usage, expiresAt, isFreeTier }`. 404 for unknown or other user's id,
  401 on OpenRouter 401 (stored key kept; owner decision on PR #15), 502 on network failure,
  timeout, non-OK or malformed body. The route changes nothing.
- `tests/account-limits.test.mjs`: 5 tests, mocked `fetch`, no network.
- `docs/decisions/0003-openrouter-key-limits.md` (status: proposed).

## Next steps, in order

1. Reviewer: review the PR.
2. Owner: accept ADR-0003. Then rebuild `docs/INTERVIEW.md` with `interview-explainer`
   (not in this issue's file list; see issue comment).
3. A later issue shows these figures in the Accounts tab.

## Commands to resume

```
git worktree add ../wt-9 agent/9-account-limits && cd ../wt-9 && npm ci
node --test tests/account-limits.test.mjs
npm test && npm run typecheck
bash scripts/check-adr.sh origin/main
```

## Tried and failed

- `npx prettier --check` fails on `server/api.ts` on `origin/main` too (no prettier config in the
  repo, defaults differ from house style). Did not reformat.

## Open questions

- No privacy notice exists yet (pre-existing, tracked by prelaunch-audit per the spec).
