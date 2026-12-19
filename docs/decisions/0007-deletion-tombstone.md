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

**This window assumes the access token lives well under 24 hours.** The owner's decision of
2026-12-19 that sign-ins last a day is about the login session, not the access token; the
access token stays at about 15 minutes. Any change to the access token's lifetime has to
revisit the 24-hour window here.

## Decision

A table `tandem.deleted_users (owner text primary key, deleted bigint not null)` with RLS on.
`markDeleted(db, owner, now)` upserts a row. `isDeleted(db, owner, now)` is true only for a
row newer than 24 hours. The `/api` middleware returns the existing `sessionEnded()` 401 for a
tombstoned owner on every route. The check runs right after the signed-in check, so anonymous
requests do not trigger a lookup.

**Order #25 must use:** `markDeleted` first, then `deleteAccount` (data, then the auth user).

## Why

- **Tombstone first.** Once the row exists, no request from that `sub` reaches a handler, so
  nothing can be written back while data is being deleted. If `deleteAccount` then fails, the
  user can't use the API for 24 hours, but their data is still there. Retrying #25 is safe
  because `markDeleted` can run twice.
- **24 hours.** The tombstone only has to outlive any token issued before deletion. That is
  15 minutes by the library default, and the deployed value is unknown (see Context). 24 hours
  is 96 times the default, so a deployment configured for up to a day is still covered. Once
  every token issued before deletion has expired, a tombstone protects nothing, so keeping it
  longer would hold a user id for no purpose (storage limitation, see below). Tokens can't be
  issued after the auth user is deleted, so later tokens are not a risk. One exception: if the
  auth step fails, #25 returns `auth_failed` and the user retries. The retry calls
  `markDeleted` again, and the window restarts from the retry (`greatest(...)` never shortens
  it).
- **`greatest(old, new)` on conflict.** A second `markDeleted` with an older `now` (clock skew
  between servers) can't shorten the window.
- **Fail closed.** If the lookup throws, the error reaches the existing `api.onError` and the
  request returns a 500. It never passes silently. A test covers this.
- **An empty owner is refused.** `markDeleted(db, '')` throws, because a tombstone on `''`
  means the caller has a bug (PR #32 review, finding 3).

## Cost

- **Per signed-in `/api` request:** one indexed primary-key lookup on `deleted_users`, through
  the existing `db.atomic`. On Postgres (`server/postgres.ts`) that is a pool checkout plus
  `begin`, the `select`, and `commit`: three round trips on a connection already open to the
  database the request uses anyway. There is no new service and no new network destination.
- **Table size:** one row per account deleted in the last day, plus older rows until #29
  purges them. The lookup stays an index probe at any size.
- **Deferred:** folding the lookup into a single round trip, or into the route's own
  transaction. Signal: p95 API latency shows the lookup in traces. Seam: `isDeleted` is the
  only caller of the query, so the change stays in `server/tombstone.ts`.

## Consequences

- Good: no write can recreate rows for a deleted account. Reads stop too, so another tab can't
  show the deleted workspace.
- Good: the check covers every current and future route under `/api`, because it lives in the
  shared middleware.
- Bad, and accepted: every signed-in request pays for the lookup above.
- Bad, and accepted: if the database is down, every request already fails. This check adds no
  new failure mode.
- Bad, and accepted: rows older than 24 hours stay in the table until #29 adds a purge. They
  are ignored by the check, hold only a random id, and are not served anywhere.
- Follow-up work:
  - #25 calls `markDeleted` before `deleteAccount` and tests that a second request with the
    same token gets a 401.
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
- After #25 ships, its route test shows a second request with the same token gets a 401.
- Revisit if the measured token lifetime is longer than about 12 hours, or if the lookup shows
  up in latency traces.
