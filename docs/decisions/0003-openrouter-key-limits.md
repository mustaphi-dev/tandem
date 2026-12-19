# ADR-0003: Read OpenRouter key limits on request, store nothing

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #9

## Context

GOAL.md says "Show what each connection can do". For an OpenRouter connection Tandem knows
the models but not the key's spending limit, what is left of it, or when it expires. People
hit an unexplained 402 (key limit or balance) or a silent expiry. Tandem prefills a $1 limit
and a 1-day expiry on OpenRouter's consent page today (`server/oauth.ts`, `authorization`).

OpenRouter exposes this for the calling key at `GET https://openrouter.ai/api/v1/key`
(https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key, read 2026-12-19).
`limit`, `limit_remaining` are numbers or null (null = no limit); `usage` is a number;
`is_free_tier` is a boolean; `expires_at` is an ISO 8601 UTC string, null, or absent (it is
the only field not listed as required). The response also carries fields Tandem has no use
for, including `label`, `creator_user_id`, `organization_id` and `workspace_id`.

System-design problems in play: 5 (reliability: OpenRouter can be slow or down) and 8
(tenancy: one user must never read another's account). Not in play: heavy reads or writes,
real-time, background work, search.

## Options considered

1. **Proxy on request, store nothing**: a new `GET /api/accounts/:id/limits` loads the
   caller's own sealed key, calls OpenRouter with a 10 s timeout, returns five fields, and
   changes nothing in Tandem.
   Pros: no new table, no stale numbers, no new personal data at rest. Cons: one OpenRouter
   call each time the client asks.
2. **Cache the result in Postgres**: fewer calls. Cons: a new table of per-user spending
   data with its own retention rule, and numbers that go stale while the user spends.
3. **Do nothing**: users keep meeting 402s and expiries with no explanation.

## Decision

Option 1. The endpoint passes through `limit`, `limitRemaining`, `usage`, `expiresAt` and
`isFreeTier` only. It stores nothing and deletes nothing: an OpenRouter 401 returns 401 and
the stored key stays in place (owner decision on PR #15, 2026-12-19).

## Why

- No new data at rest, so no new retention rule or privacy notice entry for stored data.
- The figures change with every reply, so a cache would show wrong numbers.
- It reuses the existing safety pattern for OpenRouter calls in `server/api.ts`: owner-scoped
  `loadKey`, `redirect: 'error'` and a timeout.
- A GET has no side effects. Unlike the reply path, it does not unlink the key on a 401.
  GET requests skip the origin check in `server/api.ts` (`rejectedOrigin`), and the
  `tandem_token` cookie is `SameSite=Lax`, so another site can make a signed-in user's
  browser send this GET. With no side effects, that request can only read data the
  attacker cannot see (same-origin policy, no CORS). The key is removed on a 401 from a
  reply, or when the user clicks Disconnect.

## Consequences

- Good: users can see their key's limit and expiry; Tandem holds no extra data.
- Bad, and accepted: each call costs one OpenRouter round trip (up to 10 s). A key that
  OpenRouter rejects stays stored until the next reply gets a 401 or the user disconnects.
- Follow-up work: the Accounts tab UI that shows these numbers (separate issue). Caching,
  only if OpenRouter returns 429 on `/api/v1/key` (trigger from the spec).

## Security and UK compliance impact

- Attack surface: one new authenticated GET route. It returns 404 for an unknown id or another
  user's id, because `loadKey` filters by `(owner, id)`. The key is only sent to
  `openrouter.ai`, as it already is for models and replies. Responses carry `no-store`. The
  route writes nothing, so a GET sent from another site cannot change or delete data.
- Personal data: usage figures tied to a person's key are read from OpenRouter and returned to
  that person only. Nothing is stored or logged. OpenRouter's identifiers (`creator_user_id`,
  `organization_id`, `workspace_id`, `label`) are dropped by the zod schema.
- No cookies, tracking, payments or new recipients of data.

## How we will know it was right

`tests/account-limits.test.mjs` covers the owner-only read, nulls, a 401 that
leaves the stored key in place, timeout and network failure, and that the key never appears in
a response. Revisit if OpenRouter returns
429 on this call, or if the UI needs the figures without a live call.
