# Handoff: issue #82

Branch: `agent/82-server-session-lifetime`
Last updated: 2026-12-19 18:25 UTC by builder (Claude Code)

## State

partial: code and local evidence done; preview evidence missing (draft PR).

## Done so far

- `amplify.jsonc` `backend.auth.session`: `{ "expiresIn": 86400, "updateAge": 172800 }`.
- ADR-0015 with schema evidence, local evidence, the transition, and the recommendation now
  that PR #38 is merged (it merged at 18:12 UTC while this was being built).
- Local checks: config accepted; `expiresAt - createdAt` = 86400 s; 300/600 no-slide check;
  300/0 control; local access token `exp - iat` = 900 s.

## Next steps, in order

1. Owner runs the preview check (exact commands in the PR body) and pastes the results.
2. Builder or owner copies the preview evidence into ADR-0015 and marks the PR ready.
3. After production has run with it for 7 days: a new issue to remove the client-side revoke
   from `src/account.ts` (PR #38), if the owner agrees.

## Commands to resume

```
npm ci
aws amplifygen3 local run        # local backend at the port `aws amplifygen3 local status` shows
npm test && npm run typecheck && bash scripts/check-adr.sh origin/main
```

Local auth calls need the header `apikey: hpk_v1.local` (the local stack's publishable key).

## Tried and failed

- Not deployed to preview: README does not state preview is the default target, so the
  builder did not deploy.

## Open questions

- Does the hosted service accept and honour `backend.auth.session`? Only the preview check answers it.
