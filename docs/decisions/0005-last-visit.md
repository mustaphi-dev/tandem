# ADR-0005: Record each user's last visit as one date, written at most once a day

- Status: accepted
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #28

## Context

The owner decided that a user's data is deleted 3 months after their last visit (#19, round 3,
2026-12-19). Tandem has no record of a last visit. `tandem.sessions.updated` changes only when a
session is written, so a person who only reads looks inactive. No other table holds a time per
user (`migrations/`). The deletion sweep (#29) and its schedule (#30) need this record first.

Every API request goes through `createApiHandler` in `server/runtime.ts`, which already knows the
signed-in user (`identify`) and holds the database (`connect`).

System-design problems in play: 2 (writes: a write on every request would add a database write
to every page load) and 5 (reliability: the record must never break a request). Not in play:
heavy reads, real-time, search. Expected load: Tandem has no live users yet (build phase); the
design writes one row per active user per day per server instance.

## Options considered

1. **One date per user, upserted at most once a day**: a `tandem.last_visit (owner, day)` table.
   The API handler records the visit after sign-in, without waiting for it. An in-process cache
   skips the database for repeat requests the same day, and the upsert only moves the date
   forward.
   Pros: one small row per user, one write per user per day, nothing on the request path.
   Cons: a per-process cache, so each server instance writes once a day.
2. **Timestamp on every request**: exact, but a database write on every request, and more
   personal data (a timestamp of every visit) than the rule needs.
3. **Derive it from `sessions.updated`**: no new table, but misses readers, invited members and
   people who only connect accounts, so it would delete active users.
4. **Do nothing**: the 3-month rule cannot be applied.

## Decision

Option 1. A visit is any API request from a signed-in user that reaches the API after a
successful `identify` and `connect`. The day is the UTC date (`YYYY-MM-DD`).

## Why

- Daily granularity is all a 3-month rule needs, and it holds the least data: one date per user.
- `on conflict (owner) do update set day = excluded.day where tandem.last_visit.day < excluded.day`
  makes the write idempotent and stops an out-of-order or older request moving the date back.
- The cache is a `Set` of owners for the current day, cleared when the day changes, so it holds at
  most one entry per user seen today. A failed write removes the owner from it, so the next
  request that day tries again.
- The call is not awaited and its error is caught and logged by name only (same style as the
  existing `Tandem API unavailable` log), so a slow or failed write never delays or fails the
  request and no connection details reach the logs.

### Backfill

The migration gives every user who already holds data the UTC date at migration time as their
last visit.
"Holds data" means an owner in `tandem.sessions`, `tandem.accounts`, `tandem.usage` or
`tandem.account_usage`, or a member in `tandem.members`. Issue #28 named `sessions` only. The other tables are added so that
people with only a connected account, usage or a shared-session membership also get a row: the
sweep (#29) only selects owners from `tandem.last_visit`, so without a row their data would never
expire. Everyone gets a full 3 months from this release; nobody is deletable on the day it ships.

### Rollback

`drop table tandem.last_visit;` and revert `server/runtime.ts` and `server/activity.ts`. Nothing
else reads the table until #29 merges. After #29 merges, roll back #29 first.

## Consequences

- Good: the retention rule has the record it needs, at one write per user per day.
- Bad, and accepted:
  - Several server instances each write once per user per day (the cache is per process).
  - The write runs after the response starts. If the runtime freezes the process between
    requests, the write finishes on the next request or is lost. A later request records the
    visit again, that day or on the next visit. If the lost write was on the user's final visit,
    nothing repairs it: the stored date stays at their previous recorded visit, which can be much
    earlier. The sweep (#29) should therefore keep a small grace margin past 3 months.
  - The day is UTC, so a visit late in the evening in the US counts as the next day.
- Follow-up work:
  - #29 (sweep) and #30 (schedule).
  - An account that signed up and never stored anything has no row until its next visit. #29 must
    find those another way.

## Security and UK compliance impact

- Personal data: one new field per user, the date of their last visit, keyed by the auth `sub`.
  Purpose: applying the retention rule. Kept until the user's data is deleted (by #24 or #29).
  It is not shown to other users, not sent to any third party, and not used for analytics,
  advertising or training.
- No new endpoint, cookie, tracking or recipient. The table has row level security on with no
  policies, like the other `tandem` tables, so only the admin connection reads it.
- Logs carry a fixed message and the error name only, never the owner id.

## How we will know it was right

`tests/activity.test.mjs` covers the first insert, no database call for a repeat the same day, the
next day, an older day, a retry after failure, the runtime wiring, signed-out requests, a failed
or stalled write, and the backfill. Revisit if the database shows write pressure from
`last_visit`, or if Tandem moves to many short-lived instances (then move the cache to a shared
store or compare in SQL only).

## Amendment, 2026-12-30: brought up to date before merging

- The migration has a new timestamp, `20261230090000`. The first one was older than migrations that have already run in production.
- `deleteAccount` removes the date with the rest of the account's data (ADR-0004). A visit is not recorded once the account has its deletion mark (ADR-0007), so a write that is still running cannot bring the row back. A write that starts in the same instant as the mark can still store one row, as ADR-0007 accepts for other writes. `scripts/count-leftovers.sql` counts such rows.
- The privacy notice lists the date and what it is for. It also says that accounts are not deleted automatically yet.
- Until the sweep (#29) and its schedule (#30) exist, nothing reads the date. It is collected first because the 3 months can only be counted from recorded visits.
