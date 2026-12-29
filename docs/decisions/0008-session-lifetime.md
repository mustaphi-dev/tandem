# ADR-0008: End sign-ins 24 hours after they begin, from Tandem's own client

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #36

## Context

The owner decided on 2026-12-19: "sign ins should last for a day". Issue #36 reads that as:
after you sign in, you stay signed in for at most 24 hours, then you must sign in again, even if
you used Tandem during that day. This is the lifetime of the sign-in **session**. The
15-minute access token (JWT) is a separate thing and does not change.

**The default today is 7 days, sliding.** Nothing in the repo sets a session lifetime.
`amplify.jsonc` `backend.auth` sets only `appName` and `emailAndPassword`. The auth client
`@aws-amplifygen3/auth-js` 1.0.0 bundles BetterAuth 1.7.7, whose defaults are
`expiresIn: 3600 * 24 * 7` and `updateAge: 1440 * 60`
(`node_modules/@aws-amplifygen3/auth-js/node_modules/better-auth/dist/context/create-context.mjs:147-148`).
A session read more than `updateAge` (1 day) after its last refresh gets a new 7-day expiry
(`.../better-auth/dist/api/routes/session.mjs:179-180`). So someone who uses Tandem every day
is never signed out. These are the library's defaults. The hosted Amplify auth service runs
the server, and its configuration is not in this repo, so the deployed values are not
confirmed. A third-party test of Gen 3 auth also saw a 7-day session and a 15-minute JWT:
https://dev.classmethod.jp/articles/amplify-gen2-session-revoke (a blog, not official docs).

**What the client can do.** The installed client exposes, on `backend().auth`
(`node_modules/@aws-amplifygen3/auth-js/dist/types.d.mts:282-317`):

- `listSessions()`: `GET /auth/list-sessions`. Each session has `token`, `createdAt`
  (ISO-8601), `expiresAt`, `updatedAt`, and optionally `ipAddress` and `userAgent`
  (`.../auth-js/dist/main/lib/types.d.ts:315-330`).
- `revokeSession({ token })`: `POST /auth/revoke-session`
  (`.../auth-js/dist/BackendAuthClient.mjs:2030-2034`). Afterwards `_resyncAfterRevoke`
  (`:2803-2815`) re-reads the session from the cookie, but only if the client has a cached
  session. It clears the cache and emits `SIGNED_OUT` only when that re-read finds no session.
  Tandem does not listen for `SIGNED_OUT` (no `onAuthStateChange` in `src/`). It relies on
  the next `/auth/token` call answering 401 instead.

**Access token lifetime.** BetterAuth's JWT plugin signs with
`options?.jwt?.expirationTime ?? "15m"` (`.../better-auth/dist/plugins/jwt/sign.mjs:81`).
`src/account.ts` caches the token for 12 minutes and gives the `tandem_token` cookie
`Max-Age=900`. **`exp - iat` was not measured on a real token** for this ADR: no dev
sign-in was available to the builder. To measure, sign in on a preview, decode the
`tandem_token` cookie and subtract `iat` from `exp`.

**Does the token say when the user signed in?** Not reliably. The JWT type has required
`iat` (when *this token* was minted, every 12 minutes) and `session_id`, and an optional
`amr` that may carry `{ method, timestamp }` entries
(`.../auth-js/dist/main/lib/types.d.ts:684-715`). Whether the hosted service puts `amr`
timestamps in Tandem's tokens is not verified.

**The token does say what time it is on the auth server.** `iat` is set by the server when it
signs the token: `iat: Math.floor(Date.now() / 1e3)` in
`.../better-auth/dist/plugins/jwt/sign.mjs:123`. Tandem uses it as "now", so a wrong device
clock plays no part in the age check.

## Options considered

1. **Client-side revoke (chosen).** When `accessToken()` mints a JWT, Tandem reads the
   token's `iat` (server time), lists the user's sessions and revokes each one whose
   `createdAt` is 24 hours or more before `iat`. If it revoked any, it mints again. When the
   current session was revoked, `/auth/token` has no session to mint from, so no token is
   sent, the next `/api` call gets `401` with `X-Tandem-Session: ended`, and the app shows
   sign-in. Pros: uses only calls the installed client documents; also ends the user's old
   sessions on other devices; no server or config change. Cons: runs only in Tandem's own
   client (see Consequences); one extra auth request per token refresh (about every 12
   minutes while a tab is open).
2. **`backend.auth.session.expiresIn` in `amplify.jsonc` (unconfirmed).** BetterAuth has
   `session.expiresIn`, `session.updateAge` and `session.disableSessionRefresh`. The
   auth-js docs say the server is "configured declaratively (`backend.auth` in
   `amplify.jsonc`)" (`.../auth-js/dist/errors.d.mts:879`) but name no `session` key. Pros: a
   real server-side cap that covers copied sessions. Cons: adding an undocumented key is a
   guess; it might be ignored or fail the deploy. Open owner question on #36.
3. **Server check of JWT `amr` timestamps in `server/identity.ts`.** Refuse a token whose
   sign-in time is 24 hours old. Pros: enforced on Tandem's server for every request. Cons:
   `amr` is optional and not verified to be present; `server/identity.ts` is out of scope for
   #36.
4. **Do nothing.** Sign-ins last 7 days and slide with use. Does not meet the owner's
   decision.

## Decision

Option 1. `src/account.ts` exports `SIGN_IN_LIFETIME` (24 hours) and `sessionToken(auth)`.
It mints a token, takes the token's `iat` as "now", revokes every session with
`iat - createdAt >= SIGN_IN_LIFETIME`, and mints again only if it revoked something.
`accessToken()` calls it whenever its 12-minute token cache runs out. If the token cannot be
decoded, has no `iat`, or the session list fails, nothing is revoked and the user stays signed
in until the next refresh: this is a lifetime cap, not the auth check, and a network blip or
an unexpected token shape must not sign people out.

## Why

- It meets the owner's decision with calls the installed client documents, without guessing a
  config key (option 2) or relying on an unverified claim (option 3).
- `src/main.tsx` refreshes the token every 10 minutes and the token is cached for 12, so an
  idle tab mints a token, and runs the revoke, about every 20 minutes (sooner when the user
  acts, because `request()` mints once the cache runs out). The session ends **on the
  server** within about 20 minutes of reaching 24 hours, and that same refresh shows sign-in
  in the tab (see Consequences). A tab opened after 24 hours is signed out on its first `/api`
  call.
- Using the token's `iat` costs nothing extra: the normal path is still two auth calls (token
  and session list); a third and fourth (revoke, re-mint) happen only when something is stale.
- The sign-out path already exists: an empty token clears the `tandem_token` cookie, the
  server answers `401` + `X-Tandem-Session: ended` (`server/api.ts`, `sessionEnded`), and
  the client reloads to the sign-in page (`src/openrouter.ts`, `src/main.tsx`).

## Consequences

- Good: a sign-in used daily now ends after one day in Tandem's own client. Stale sessions
  on the user's other devices are revoked too, the next time any Tandem tab of that user
  refreshes its token.
- **Bad, and accepted for now: the cap runs only in Tandem's own client.** The server still
  accepts a session until its own expiry (up to 7 days, sliding, by the library default).
  Someone who copies the session cookie out of the browser can keep using it, and keep it
  alive, unless a Tandem tab of that user runs the revoke first. A server-side cap (option 2)
  closes this; it waits on the owner's answer on #36.
- Bad, and accepted: one extra `GET /auth/list-sessions` per token refresh.
- **An idle open tab shows sign-in once its sign-in has ended** (issue #49). `Store.poll`
  goes through `request()`, so a `401` with `X-Tandem-Session: ended` reloads the tab to the
  sign-in page at the next 4-second poll while a shared or guest session is open. The
  10-minute refresh in `src/main.tsx` reloads the tab when `accessToken()` returns `''`; a
  network error is ignored and retried at the next refresh. Because the token is cached for
  12 minutes, an idle tab asks the auth service about every 20 minutes, so it shows sign-in
  up to about 20 minutes after the sign-in ends. With no backend URL there is no refresh.
- The age check uses server time (`iat`) and server `createdAt`, so the device clock does
  not matter. A token with no `iat` or an unreadable payload revokes nothing (fails open).
- **The access token must stay well under 24 hours.** ADR-0007 (PR #35, issue #34) refuses a
  deleted user's tokens for only 24 hours and relies on tokens being short-lived. This ADR
  also relies on it: a revoked session's last token keeps working until its `exp`, so the
  real cap is 24 hours plus at most one token lifetime (about 15 minutes). Any change to the
  access-token lifetime must revisit both ADRs.
- Follow-up work:
  - Owner: confirm whether `backend.auth.session.expiresIn` (and `disableSessionRefresh`) is
    supported. If yes, a one-line `amplify.jsonc` change adds the server-side cap.
  - On a preview, decode a real token: confirm `iat` is present (the cap depends on it; with
    no `iat` nothing is revoked) and measure `exp - iat`.
  - Privacy notice (`public/privacy.html`, PR #27 / #20) must say sign-ins last one day.

## Security and UK compliance impact

Shorter sign-ins reduce the window for a stolen or forgotten session, which helps UK GDPR
Art. 32 (security of processing). The client reads the user's own session list, which
includes IP address and user agent; Tandem reads only `createdAt` and `token`, and stores,
logs and sends nothing new. No new cookie; the existing session cookie lives for a shorter
time. The privacy notice must state the one-day sign-in (follow-up above).

## How we will know it was right

- `tests/session-lifetime.test.mjs`: a session exactly 24 hours old is revoked and no token is
  returned; one a minute younger is kept; only the stale sessions among several are revoked;
  with the device clock a day fast a fresh sign-in is kept, and a day slow a day-old one ends;
  a token without `iat` or that cannot be decoded revokes nothing; a failed session list
  revokes nothing; a revoke whose response is lost still returns no token.
- On a preview: sign in, wait past 24 hours (changing the device clock no longer has any
  effect) with the tab left idle, and the tab shows sign-in within about 20 minutes.
- Revisit when the owner answers the `amplify.jsonc` question, or if the access-token
  lifetime changes.
