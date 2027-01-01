# Handoff: GHSA-q4hw-fpg3-5mmx

Branch: `agent/security-fixes` (was `sec/guest-photos` in the advisory's private fork)
Last updated: 2027-01-01 by builder (Claude Code)

## State

done, waiting for the owner's review

## Done so far

- When a guest deletes a photo they sent, the stored picture goes too, unless something else names it (`deleteFile` in `server/files.ts`). Before, everyone in the session could still open it by its address.
- `scripts/clear-deleted-files.ts` also removes the pictures left behind before this fix. **The owner has to run it once on each database, after a backup.**

## Next steps, in order

1. Merge the pull request from `agent/security-fixes`. The required check cannot run in a private fork, so all six fixes go in together there. They were deployed to production first.

## Commands to resume

```
node --test --test-force-exit tests/files.test.mjs tests/clear-deleted-files.test.mjs
```
