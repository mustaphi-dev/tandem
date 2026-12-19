# Handoff: issue #34

Branch: `agent/34-deletion-tombstone`
Last updated: 2026-12-19 14:30 UTC by builder (Claude Code)

## State

done. Ready for review; `changes-requested` stays on until the coordinator re-reviews.

## Done so far

- `migrations/20261219140000_deleted_users.sql`: creates `tandem.deleted_users (owner text primary key, deleted bigint not null)` with RLS on.
- `server/tombstone.ts`:
  - `markDeleted(db, owner, now)` is an upsert. On conflict it keeps `greatest(old, new)`, so it never shortens the window. It throws on an empty owner.
  - `isDeleted(db, owner, now)` counts only rows newer than 24 h.
- `server/api.ts`: the `api.use('*')` middleware returns `sessionEnded()` for a tombstoned owner. The check runs right after the `!c.env.owner` check. If the lookup fails, the request goes to `onError` and returns 500.
- `tests/tombstone.test.mjs`: 6 tests. Seven mutations were tried and every one fails at least one test.
- `docs/decisions/0007-deletion-tombstone.md` (proposed).

- `tests/drive.test.mjs:19`: the fake env is now `{ owner, db: { atomic: async () => [[]] } }` (approved on #34, 2026-12-19). `npm test` 195/195.
- ADR-0007 now says plainly that the 24 h window assumes the access token lives well under 24 h. The owner's "sign-ins should last for a day" (2026-12-19) is the login session, not the token; a separate planner issue covers it. Any token-lifetime change must revisit ADR-0007.

- Review fixes (PR #35 review 6424132544), docs only: ADR-0007 now records the exact `DELETE /api/account` exemption that #25 adds (option a), that `deleteAccount` must never delete from `deleted_users` and #35 merges before #32, the corrected cost and failure text for `/api/search` and `/api/drive`, and the token-lifetime paragraph moved into Context. PR body rewritten for the current head.

## Next steps, in order

1. Review of PR #35.
2. Owner accepts ADR-0007; then rebuild `docs/INTERVIEW.md`.
3. #25 uses `markDeleted` before `deleteAccount`; #29 purges rows older than 24 h.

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
