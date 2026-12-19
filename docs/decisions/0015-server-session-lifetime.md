# ADR-0015: The sign-in service ends a session 24 hours after sign-in, with no extension

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (decided option 1 on 2026-12-19, comment on #36), builder agent (proposed this record)
- Issue: #82

## Context

Sessions last 7 days and slide with use. `amplify.jsonc` `backend.auth` sets no `session`
block, so the defaults apply: `expiresIn` 604800 and `updateAge` 86400. The owner wants a
24-hour cap that the server enforces, so it also covers a session cookie copied out of the
browser. On 2026-12-19 the owner chose option 1: the sign-in service itself ends the session.
PR #38 (#36, ADR-0008) is the other option: the client revokes its own session after 24 hours.
PR #38 merged on 2026-12-19 at 18:12 UTC, so main already has that client-side cap
(`src/account.ts:33` `SIGN_IN_LIFETIME`, `:53` the age check).

**The config key.** The public Amplify docs have no Gen 3 auth config reference (web search
2026-12-19 found only Gen 1 and Gen 2 Cognito pages). The AWS CLI ships the JSON Schema it
validates `backend.auth` against:
`~/aws-cli/awscli/customizations/amplifygen3/local/auth-config.schema.json` (aws-cli 2.43.7).
Its description says the service's AuthConfiguration shape is the single source of truth and
this file is the CLI's copy of the schema derived from it.

- Lines 37-39: top-level `"session": { "$ref": "#/definitions/SessionConfiguration" }`.
- Lines 631-655, `SessionConfiguration`, `additionalProperties: false`:
  - `expiresIn`: integer, 300 to 31536000, "Seconds a session stays valid. Defaults to 604800 (7 days)."
  - `updateAge`: integer, 0 to 31536000, "Seconds between session-expiry refreshes. Defaults to 86400 (1 day). `0` refreshes on every request."
  - `freshAge`: not used here.
- `disableSessionRefresh` is not in the schema (`grep` finds nothing), and
  `additionalProperties: false` rejects unknown keys.

**How refresh works.** The client bundles BetterAuth 1.7.7
(`node_modules/@aws-amplifygen3/auth-js/node_modules/better-auth/package.json`). In
`.../better-auth/dist/api/routes/session.mjs`, line 155 ends any session with
`expiresAt < now`. Lines 179-181 then refresh only if
`expiresAt - expiresIn + updateAge <= now`.

## Options considered

1. **Server session config, `expiresIn` 86400 and `updateAge` 172800** (chosen). The service
   stops honouring the session 24 hours after sign-in. Covers every client and a copied cookie.
   Needs proof that the hosted service accepts and honours the block.
2. **Server session config with `disableSessionRefresh: true`.** The BetterAuth name for "never
   extend". Not in the schema, so `aws amplifygen3 local run` and the hosted service would
   reject the config.
3. **Client-side revoke only (PR #38, ADR-0008, merged).** The app revokes its own session after 24 hours.
   Does not cover a copied cookie (ADR-0008, "Bad, and accepted"). Adds one
   `GET /auth/list-sessions` per token refresh and a second lifetime rule in `src/account.ts`.
4. **Do nothing.** Sessions keep lasting 7 days and sliding with use.

## Decision

Set `backend.auth.session` to `{ "expiresIn": 86400, "updateAge": 172800 }` in `amplify.jsonc`.

## Why

- The owner chose option 1.
- `updateAge > expiresIn` stops the slide without `disableSessionRefresh`. A refresh needs
  `expiresAt - 86400 + 172800 <= now`, that is `now >= expiresAt + 86400`. Line 155 has already
  ended any session with `expiresAt < now`, so no live session is ever refreshed.
  `updateAge == expiresIn` would allow a refresh at the exact millisecond `now == expiresAt`,
  so the value is strictly larger.
- The server is the only place that can end a session whose cookie was copied out of the browser.

## Consequences

- Good: every session ends 24 hours after sign-in, whatever the client does, and use does not
  extend it. One config line, no app code.
- Good: the access token (`tandem_token`, `/auth/token`) can only be minted while the session
  lives. The real cap is 24 hours plus one access-token lifetime. Locally that token lives
  900 s (15 min), matching the BetterAuth default (`better-auth/dist/plugins/jwt/sign.mjs:81`).
- **The transition.** Sessions created before the deploy keep the `expiresAt` they already
  have. Under the new `updateAge` the server never refreshes them again, so on the server each
  ends at most 7 days after its last refresh. Nobody is signed out at deploy time. Because
  PR #38 is merged, a Tandem tab still revokes such a session once it is 24 hours old, so in
  practice only a copied cookie of a pre-deploy session outlives 24 hours, for at most 7 days.
- Bad, and accepted: the hosted service's BetterAuth version is not known. The schema says its
  members keep BetterAuth's `BetterAuthOptions` names and structure, and the local image
  (1.2.1) honours the setting, but only the preview check proves the hosted service does.
- Follow-up work:
  - Preview check (below). Production deploy is owner only.
  - The privacy notice line requested on #20 ("You stay signed in for up to one day. After
    that, you sign in again.") becomes true when this reaches production, not before.

**This supersedes ADR-0008's option 1 as the main cap.** With both in place, the server ends a
new session at exactly `createdAt + 24 h`, the moment the client check (which runs at each token
refresh, about every 12 minutes) would first call it 24 hours old. After that the client cannot
list or revoke it. So for sessions created after the deploy, the client code has nothing left to do; it only costs one `GET /auth/list-sessions` per
token refresh and keeps a second lifetime rule in `src/account.ts`.

Recommendation (the owner decides): once the preview check passes, ship this to production. At
least 7 days after that, every pre-deploy session has ended on the server, and the client-side
revoke from PR #38 can be removed in its own issue. Keep the `401` + `X-Tandem-Session: ended`
handling in `server/api.ts`: it serves the deletion tombstone (ADR-0007) too. If the preview
check fails (config rejected or ignored), keep PR #38's client-side revoke as the cap and record
that here.

## Security and UK compliance impact

Shrinks the window in which a stolen session cookie or an unattended signed-in browser gives
access: from 7 days, extended by every use, to 24 hours from sign-in. No new personal data,
cookies or storage. The session cookie (`amplifygen3.session_token`) is the same cookie with a
shorter server-side life. The UK, EU and US compliance checks are in PR #<this PR>.

## How we will know it was right

Local evidence (aws-cli 2.43.7, local backend image 1.2.1, 2026-12-19; token, IP, user agent,
ids and email redacted):

- Committed values (86400 / 172800): `aws amplifygen3 local run` started with no validation
  error ("Applied 6 pending migrations", Vite ready). After sign-up, `GET /auth/list-sessions`
  gave `createdAt 2026-12-19T18:10:06.562Z`, `expiresAt 2026-12-20T18:10:06.562Z`:
  `expiresAt - createdAt = 86400.0 s`. A token from `GET /auth/token` had `exp - iat = 900 s`.
- No-slide check, temporary values not committed (300 / 600). Session created
  `18:10:35.028Z`, `expiresAt 18:15:35.028Z`:
  - 18:11:13 (`list-sessions`, then `get-session`): `expiresAt 18:15:35.028Z`.
  - 18:14:13 (`list-sessions`): `expiresAt 18:15:35.028Z`, unchanged.
  - 18:15:38: `list-sessions` 401 `UNAUTHORIZED`, `get-session` `null`, `/auth/token` 401.
    `src/main.tsx:383` renders the signed-out page when `currentUser()` (get-session) is null.
- Control, temporary values not committed (300 / 0). Session created `18:16:09.266Z`,
  `expiresAt 18:21:09.302Z`. At 18:17:09 `get-session` moved it to `18:22:09.380Z`. So the
  check above would have caught a slide.
- Not checked in a browser: the app showing sign-in after expiry. The evidence for it is the
  `get-session` null result and `src/main.tsx:383`.

Preview evidence: **not yet collected.** On preview, sign in, then read the session from
`GET /auth/list-sessions` and show `expiresAt - createdAt` = 86400 s. Decode `tandem_token` and
record `exp - iat`. Until this is pasted, the hosted behaviour is unverified.

Revisit if users complain about signing in every day, or if the hosted service ever adds
`disableSessionRefresh` to the schema.
