# Handoff: issue #42

Branch: `agent/42-deletion-record`
Last updated: 2026-12-19 18:39 UTC by builder (Claude Code)

## State

done (PR #85 review fixes pushed; awaiting re-review and the owner's written acceptance of the production-key ordering)

## Done so far

- `migrations/20261219160000_deletion_records.sql`: `tandem.deletion_records` (primary key
  `(email_hash, signed_up)`, index on `deleted`) and `tandem.holds`, RLS on both.
- `server/deletion.ts`: `emailHash`, `getUser` before deleting, the record insert as the first
  statement of the deletion transaction, `skipHeld` / `'held'`, `purgeDeletionRecords`, and
  `node server/deletion.ts hash <email>`.
- PR #85 review fixes: key trimmed where read; no `getUser` without a key; NFC and leading-`+`
  normalisation; `holds.since` in UTC; ADR key setup saves the key first and sets it with
  `printf %s`; the production key waits for the privacy notice.
- `tests/deletion-record.test.mjs` (15 tests, 21 with subtests); `tests/account-deletion.test.mjs` fake admin has
  `getUser`, the real-admin test checks both signed requests.
- `docs/decisions/0009-deletion-record.md`.

## Next steps, in order

1. Review the PR.
2. Owner: accept ADR-0009 and, in writing on PR #85, that the production key is not set until
   the notice (#20 / PR #27) is live; save and set the key per the ADR.
3. #29 calls `purgeDeletionRecords` and passes `{ skipHeld: true }`; #25 adds a timeout to the
   admin calls and maps a thrown `deleteAccount` to a 500.
4. Rebuild `docs/INTERVIEW.md` once ADR-0009 is accepted (outside this issue's file list).
5. Whichever of #31 and this PR merges second keeps `last_visit` in `owned` and this change.

## Commands to resume

```
npm ci
node --test tests/deletion-record.test.mjs tests/account-deletion.test.mjs
npm test && npm run typecheck && bash scripts/check-adr.sh origin/main
```

## Tried and failed

- `npx prettier --write` without flags reformats to double quotes and semicolons. The repo has
  no config; its style is `--no-semi --single-quote --print-width 100`.
- leginfo.legislature.ca.gov returns 403; the CCPA text was read from the CPPA's statute PDF.

## Open questions

- Does the deployed auth backend answer `get-user` for a missing user with 404
  `USER_NOT_FOUND`? Assumed from `deleteUser`; not checked against a live backend.
