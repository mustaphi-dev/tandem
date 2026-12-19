# Handoff: issue #36

Branch: `agent/36-session-lifetime`
Last updated: 2026-12-19 14:12 UTC by builder (Claude Code)

## State

done (PR open, waiting for review)

## Done so far

- `src/account.ts`: `SIGN_IN_LIFETIME` (24 h) and `sessionToken(auth, now)`. It lists the
  user's sessions, revokes each with `createdAt` 24 h old or more, then mints a JWT.
  `accessToken()` calls it when its 12-minute cache runs out. A failed list revokes nothing.
- `tests/session-lifetime.test.mjs`: 6 tests with a fake auth client (boundary at exactly 24 h
  and 24 h − 1 min, current session revoked gives `''`, only stale among several, failed and
  refused list).
- `docs/decisions/0008-session-lifetime.md` (status: proposed).

## Next steps, in order

1. Review of the PR.
2. Owner: answer on #36 whether `backend.auth.session.expiresIn` / `disableSessionRefresh` is a
   supported `amplify.jsonc` key. If yes, a follow-up adds the server-side cap.
3. On a preview: sign in, decode `tandem_token`, record `exp - iat`; check `listSessions`
   returns `createdAt` and that revoking the current session shows the sign-in page.
4. Privacy notice line "sign-ins last one day" (PR #27 / #20).
5. Once ADR-0008 is accepted, rebuild `docs/INTERVIEW.md` (interview-explainer reads only
   accepted ADRs).

## Commands to resume

```
cd /Users/lovefist/dev/wt-36
npm ci
node --test tests/session-lifetime.test.mjs
npm test
npm run typecheck
bash scripts/check-adr.sh origin/main
```

## Tried and failed

- Nothing failed. No dev sign-in was available, so nothing was checked against a live backend.

## Open questions

- Server-side session expiry key in `amplify.jsonc` (owner, #36).
- Whether the hosted service puts `amr` timestamps in the JWT (not verified).
- The check uses the device clock; a clock a day or more fast ends each new sign-in at once
  (recorded in ADR-0008).
