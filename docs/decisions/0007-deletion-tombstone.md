# ADR-0007: Refuse a deleted account's sign-in token with a 24-hour tombstone

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #34 (from the PR #32 review ruling; blocks #25)

## Context

`server/identity.ts` checks a sign-in JWT locally against the auth service's public keys
(`jwtVerify` with a remote JWKS). It never asks the auth service whether the user still exists.
That is deliberate: it keeps a network call off every request.

Account deletion (#24, `server/deletion.ts` on PR #32) deletes a user's rows and then the
sign-in user. A token issued before the deletion still verifies until its `exp`. Another open
tab holding that token can still call `PUT /api/records/:id`, `POST /api/shared/.../turns` or
`/api/usage`, and those writes succeed. The rows they leave belong to a `sub` that can never
sign in again, so nobody can ask for them to be erased. The PR #32 review ruled that this
blocks the delete-account route (#25) from shipping.

**How long a token lives.** Measured from the code, not from a live token:

- The installed client bundles BetterAuth 1.7.7
  (`node_modules/@aws-amplifygen3/auth-js/node_modules/better-auth/package.json`). Its JWT
  plugin signs with `options?.jwt?.expirationTime ?? "15m"`
  (`.../better-auth/dist/plugins/jwt/sign.mjs:81`). That is a 15-minute default.
- `src/account.ts:32` describes "this 15-minute JWT", caches it for 12 minutes, and gives the
  `tandem_token` cookie `Max-Age=900`.
- `amplify.jsonc` sets no JWT lifetime.

The hosted Amplify auth service signs the tokens, and its configuration is not in this repo.
So **the deployed lifetime is unknown**. 15 minutes is the library default and what the client
assumes. To check it, sign in on a preview, decode the token from `tandem_token`, and read
`exp - iat`.

**This window assumes the access token lives well under 24 hours.** The owner's decision of
2026-12-19 that sign-ins last a day is about the login session, not the access token; the
access token stays at about 15 minutes. Any change to the access token's lifetime has to
revisit the 24-hour window here.

System-design problems in play:

- 5, reliability across two systems: the database and the auth service are deleted in
  separate steps.
- 7, concurrency: writes from another tab race the deletion.

Not in play: read or write volume, real-time, search.

## Options considered

| Option | Closes the window? | Needs | Verdict |
|---|---|---|---|
| **Tombstone table checked on every API request** | Yes, from the moment the row is written | One primary-key lookup per request | **Chosen** |
| Run `deleteAccount` a second time after the token lifetime | No. Rows exist for up to 15 min and are cleaned later | A delayed or scheduled job, which does not exist (#30 is blocked) | Rejected |
| Ask the auth service on every request (`getUser`) | Yes | A network call on every request | Rejected: latency, cost, and an outage of the auth service would take down the API |
| Do nothing | No | Nothing | Rejected: the PR #32 review blocks #25 without a fix |

## Decision

A table `tandem.deleted_users (owner text primary key, deleted bigint not null)` with RLS on.
`markDeleted(db, owner, now)` upserts a row. `isDeleted(db, owner, now)` is true only for a
row newer than 24 hours. The `/api` middleware returns the existing `sessionEnded()` 401 for a
tombstoned owner on every route. The check runs right after the signed-in check, so anonymous
requests do not trigger a lookup.

**Order #25 must use:** `markDeleted` first, then `deleteAccount` (data, then the auth user).

**One exemption, added by #25:** the check skips exactly `DELETE /api/account`, matching the
method and the full path, not a prefix. Without it, a retry of the delete after `auth_failed`
would get the 401 and never reach the handler. The exemption is safe because `deleteAccount`
can run twice and touches only the caller's own rows. This PR does not add the exemption,
because the route does not exist yet; #25 owns `server/api.ts` for that change (decision
recorded on #25, 2026-12-19, from the PR #35 review, finding 1).

**`deleteAccount` must never delete from `deleted_users`.** The tombstone has to survive the
deletion it protects.

## Why

- **Tombstone first.** Once the row exists, no request from that `sub` reaches a handler other
  than `DELETE /api/account`, so nothing can be written back while data is being deleted. If
  `deleteAccount` then fails, the user can't use the rest of the API for 24 hours, but they
  can retry the delete through the exemption. A retry is safe because `markDeleted` and
  `deleteAccount` can both run twice.
- **24 hours.** The tombstone only has to outlive any token issued before deletion. That is
  15 minutes by the library default, and the deployed value is unknown (see Context). 24 hours
  is 96 times the default, so a deployment configured for up to a day is still covered. Once
  every token issued before deletion has expired, a tombstone protects nothing, so keeping it
  longer would hold a user id for no purpose (storage limitation, see below). Tokens can't be
  issued after the auth user is deleted, so later tokens are not a risk. One exception: if the
  auth step fails, #25 returns `auth_failed`, and the auth user and its tokens still exist.
  The user retries `DELETE /api/account`, which reaches the handler only through the
  exemption above. The retry calls `markDeleted` again, and the window restarts from the
  retry (`greatest(...)` never shortens it). Without that exemption the retry is refused, so
  #25 must add it.
- **`greatest(old, new)` on conflict.** A second `markDeleted` with an older `now` (clock skew
  between servers) can't shorten the window.
- **Fail closed.** If the lookup throws, the error reaches the existing `api.onError` and the
  request returns a 500. It never passes silently. A test covers this.
- **An empty owner is refused.** `markDeleted(db, '')` throws, because a tombstone on `''`
  means the caller has a bug (PR #32 review, finding 3).

## Cost

- **Per signed-in `/api` request:** one indexed primary-key lookup on `deleted_users`, through
  the existing `db.atomic`. On Postgres (`server/postgres.ts`) that is a pool checkout plus
  `begin`, the `select`, and `commit`: three round trips. Most routes use the database
  anyway. `POST /api/search` and `POST /api/drive` did not use it before; they now need a pool
  connection for the lookup. There is no new service and no new network destination.
- **Table size:** one row per account deleted in the last day, plus older rows until #29
  purges them. The lookup stays an index probe at any size.
- **Deferred:** folding the lookup into a single round trip, or into the route's own
  transaction. Signal: p95 API latency shows the lookup in traces. Seam: `isDeleted` is the
  only caller of the query, so the change stays in `server/tombstone.ts`.

## Consequences

- Good: no write can recreate rows for a deleted account. Reads stop too, so another tab can't
  show the deleted workspace.
- Good: the check covers every current and future route under `/api`, because it lives in the
  shared middleware. The one exemption, `DELETE /api/account`, comes with #25.
- Bad, and accepted: every signed-in request pays for the lookup above.
- Bad, and accepted: if the database is down, signed-in requests to `POST /api/search` and
  `POST /api/drive` now fail with a 500, where before they did not touch the database. That is
  intended: they fail closed rather than serve a possibly deleted account. Every other route
  already failed when the database was down.
- Bad, and accepted: rows older than 24 hours stay in the table until #29 adds a purge. They
  are ignored by the check, hold only a random id, and are not served anywhere.
- Follow-up work:
  - #25 calls `markDeleted` before `deleteAccount` and tests that a second request with the
    same token gets a 401 on every other route. It adds the exact `DELETE /api/account`
    exemption and tests that a tombstoned owner can still call it and get a 204.
  - `deleteAccount` must never delete from `deleted_users`. Merge #35 before #32. After that,
    #32 gets a follow-up in `tests/account-deletion.test.mjs`: leave `deleted_users` out of the
    every-owner-table check, and test that `deleteAccount` leaves the tombstone in place
    (comment on #32, 2026-12-19). `server/deletion.ts` must not add `deleted_users` to `owned`.
  - #29 adds `delete from tandem.deleted_users where deleted < now - 24h` to the retention
    sweep.
  - Confirm the deployed JWT lifetime (`exp - iat`) on a preview. Revisit 24 hours if it is
    longer than about 12 hours.
  - `tests/drive.test.mjs` called the API with `{ owner }` and no `db`, so this check turned
    its 401/403/200 cases into 500s. Its fake env now has a stub `db` (approved on #34,
    2026-12-19).

## Security and UK compliance impact

- **Attack surface:** smaller. Old tokens of deleted accounts no longer work on `/api`.
- **Personal data stored:** the BetterAuth user id (random, `[a-zA-Z0-9]{32}` by default) and a
  timestamp. No name, email or content. It is personal data, because it was that person's
  identifier.
- **Lawful basis:**
  - Legitimate interests: the security of the service, and making sure the erasure the person
    asked for holds. The ICO lists IT security as a legitimate interest
    (ico.org.uk legitimate interests page, updated 23 March 2026, read 2026-12-19).
  - Necessity: no less intrusive way closes the window without a network call per request.
  - Balance: the person asked for deletion and is served by it.
  - Arguably also part of carrying out the erasure request itself (UK GDPR / GDPR Art 17).
- **Retention:** effective for 24 hours. The row has no purpose after that and is purged by #29.
  The ICO says "You must not keep personal data for longer than you need it"
  (storage-limitation page, read 2026-12-19).
- **Privacy notice (#20):** should say that a deleted account's id is kept for up to a day to
  block old sign-ins, and then deleted.
- **Cookies:** no change.

## How we will know it was right

- `tests/tombstone.test.mjs`:
  - after `markDeleted`, GET and write routes return 401 with `X-Tandem-Session: ended`, and no
    session row is written;
  - other users are unaffected;
  - a tombstone older than 24 hours is ignored;
  - calling `markDeleted` twice is safe;
  - a failed lookup gives a 500;
  - signed-out requests make no lookup.
- Removing the middleware check fails the tests.
- After #25 ships, its route test shows a second request with the same token gets a 401, and
  a retried `DELETE /api/account` still reaches the handler.
- Revisit if the measured token lifetime is longer than about 12 hours, or if the lookup shows
  up in latency traces.

## Amendment, 2026-12-29 (#235)

A reply or web search that was running when the account was deleted passed the check before the deletion. Its usage was written afterwards, with the deleted user's ID. The three writes that add a usage row (`record`, `reserve` and `recordAccount`) now check the tombstone in the same statement.

Accepted: a statement that starts in the same instant as the deletion can still write one row. Closing that needs a lock on every usage write.

## Amendment, 2026-12-29 (#255)

Connecting an account has the same gap: the return from the other service can finish after the deletion. `saveKey` now checks the tombstone in the statement that stores a new connection, for OpenRouter and for the tools. A tool's access is then cancelled at the service. Tandem has no way to cancel an OpenRouter key, so that key stays in the person's OpenRouter account until they remove it there.

The accepted limit above applies here too.
