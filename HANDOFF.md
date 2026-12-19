# Handoff: issue #34

Branch: `agent/34-deletion-tombstone`
Last updated: 2026-12-19 11:40 UTC by builder (Claude Code)

## State

blocked. The code is done, but CI fails on one test file outside the issue's Files list.

## Done so far

- `migrations/20261219140000_deleted_users.sql`: creates `tandem.deleted_users (owner text primary key, deleted bigint not null)` with RLS on.
- `server/tombstone.ts`:
  - `markDeleted(db, owner, now)` is an upsert. On conflict it keeps `greatest(old, new)`, so it never shortens the window. It throws on an empty owner.
  - `isDeleted(db, owner, now)` counts only rows newer than 24 h.
- `server/api.ts`: the `api.use('*')` middleware returns `sessionEnded()` for a tombstoned owner. The check runs right after the `!c.env.owner` check. If the lookup fails, the request goes to `onError` and returns 500.
- `tests/tombstone.test.mjs`: 6 tests. Seven mutations were tried and every one fails at least one test.
- `docs/decisions/0007-deletion-tombstone.md` (proposed).

## Blocker

`tests/drive.test.mjs:19` calls `api.request(..., { owner })` with no `db`. The new lookup throws, so 4 drive tests get 500 where they expect 401, 403 or 200.

The fix is one line: `{ owner, db: { atomic: async () => [[]] } }`. I tried it locally: `npm test` gave 195 pass, 0 fail. I reverted it and did not commit it, because the file is outside #34's Files list. Once the planner or owner adds it to the Files list, apply that line.

## Next steps, in order

1. Wait for `tests/drive.test.mjs` to be added to #34's Files list (see the issue comment).
2. Apply the one-line fixture change and run `npm test`.
3. Mark the PR ready for review and remove the `blocked` label.

## Commands to resume

```
cd ../wt-34 && npm ci
node --test tests/tombstone.test.mjs
npm test && npm run typecheck && bash scripts/check-adr.sh origin/main
```

## Tried and failed

- The mutation loop used `git checkout -- server/` to reset files. That does not reset untracked files and wiped the uncommitted `api.ts` edit. Commit first, then reset with `git checkout HEAD -- server/`.
- The first version of the lookup-failure test failed every query. A swallowed error still returned 500, because the workspace read failed too. The fake now fails only queries that mention `deleted_users`.

## Open questions

- Deployed JWT lifetime: the BetterAuth 1.7.7 default is 15m, but the hosted config isn't visible. Check it on a preview with `exp - iat`.
- Purging tombstones older than 24 h belongs to #29.
