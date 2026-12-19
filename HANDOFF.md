# Handoff: issue #36

Branch: `agent/36-session-lifetime`
Last updated: 2026-12-19 14:36 UTC by builder (Claude Code)

## State

done (PR #38 approved; merged origin/main e7c1848, waiting for owner)

## Done so far

- `src/account.ts`: `SIGN_IN_LIFETIME` (24 h) and `sessionToken(auth)`. It mints a JWT, uses
  its server-set `iat` as "now", revokes sessions with `iat - createdAt >= 24 h`, and re-mints
  only if it revoked something. No `iat`, an unreadable token or a failed list revokes nothing.
- `tests/session-lifetime.test.mjs`: 11 tests with a fake auth client (24 h boundary, device
  clock a day fast and slow, no `iat`, undecodable token, failed list, lost revoke response,
  signed-out user). 4 mutations all caught (in the PR).
- Review 6424165182 items 1-4 addressed (device clock, ADR open-tab wording and idle-tab gap,
  `await null` in the fake, `SIGNED_OUT` wording).
- `docs/decisions/0008-session-lifetime.md` (status: proposed).

## Next steps, in order

1. Review of the PR.
2. Owner: answer on #36 whether `backend.auth.session.expiresIn` / `disableSessionRefresh` is a
   supported `amplify.jsonc` key. If yes, a follow-up adds the server-side cap.
3. On a preview: sign in, decode `tandem_token`, confirm `iat` is present, record `exp - iat`; check `listSessions`
   returns `createdAt` and that revoking the current session shows the sign-in page.
4. Follow-up issue (coordinator): make `Store.poll` honour `X-Tandem-Session: ended`.
5. Privacy notice line "sign-ins last one day" (PR #27 / #20).
6. Once ADR-0008 is accepted, rebuild `docs/INTERVIEW.md` (interview-explainer reads only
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
- Whether real tokens carry `iat` (required claim in the client types; if missing, the cap
  silently does not apply).
