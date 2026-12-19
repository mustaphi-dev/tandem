# Handoff: issue #24

Branch: `agent/24-account-deletion`
Last updated: 2026-12-19 15:30 UTC by builder (Claude Code)

## State

done (PR open, waiting for review)

## Done so far

- `server/deletion.ts`: `deleteAccount(db, owner, admin = authAdmin())`. In one `db.atomic`
  transaction it deletes every `owner` row from the nine `tandem` tables and the `members` rows where
  `member = owner`, and sets `by`/`byId` to "Former member"/"former-member" on the user's turns in
  other people's sessions (#23 A1, B1). It then calls `admin.deleteUser`. It returns `'deleted'`, or
  `'auth_failed'` when the data is gone but the sign-in user is not. If the data step fails, it
  throws and changes nothing. Only a 404 with code `USER_NOT_FOUND` counts as already deleted,
  so retries are safe. An empty `owner` throws before anything runs.
- Review fixes (PR #32 review): the `USER_NOT_FOUND` check; `dump()` orders by `t::text`, so it
  works for any table; the empty-owner guard. There are now 11 tests.
- `tests/account-deletion.test.mjs`: 11 tests. They seed every table that has an `owner` column,
  read from `information_schema`, so a table added later and not deleted fails the test.
- `@aws-amplifygen3/auth-js` is now a direct dependency (it was already in the lockfile).
- ADR-0004 (proposed).
- After #35 merged (e7c1848): merged origin/main. The test's owner-table list leaves out
  `deleted_users`, and a new test calls `markDeleted`, then `deleteAccount`, and checks the
  tombstone is still there (12 tests). `server/deletion.ts` has a comment that `deleted_users` must
  never go in `owned` (ADR-0007). ADR-0004 now says the token window is closed by ADR-0007.
- Owner-requested fixes before merge: ADR-0004 says the token window is closed only once #25
  ships (until then nothing calls `markDeleted`), and the "Not covered" list again has the token
  window and the collaborator `appendTurns` race. The tombstone test also tombstones `bea` and checks
  that deletion leaves it alone.

## Next steps, in order

1. Owner: merge PR #32 (approved, `ready-for-owner`).
2. Whichever of #24 and #28 merges second: add `last_visit` to `owned` in `server/deletion.ts` and
   seed it in the test. The "every tandem table" test fails until then.
3. Owner or ops: check on a preview that the server role can call auth admin (ADR-0004).
4. Owner accepts ADR-0004, then someone rebuilds `docs/INTERVIEW.md`. That file is not in this
   issue's file list, and the skill reads only accepted ADRs.
5. #25: the route (call `markDeleted` before `deleteAccount`) and the UI.

## Commands to resume

```
git worktree add ../wt-24 agent/24-account-deletion && cd ../wt-24 && npm ci
node --test tests/account-deletion.test.mjs
npm test && npm run typecheck && bash scripts/check-adr.sh origin/main
```

## Tried and failed

- Nothing.

## Open questions

- Is the production role's `amplifygen3:Connect` enough for `/auth/admin/remove-user`? (unverified)
- How long are Amplify Postgres backups kept? (unknown; this affects erasure)
