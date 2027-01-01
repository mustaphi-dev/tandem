# Handoff: GHSA-x3r7-hgw7-36g4

Branch: `agent/security-fixes` (was `sec/page-pictures` in the advisory's private fork)
Last updated: 2027-01-01 by builder (Claude Code)

## State

done, waiting for the owner's review

## Done so far

- A public page shows only pictures that were stored when the owner published or updated it (`publish` in `server/public.ts`). Before, a guest could name a picture in a message and add any picture under that name after the owner had looked.
- The server keeps a picture only if a message has it attached and it was not deleted (`addImage` in `server/sharing.ts`).

## Next steps, in order

1. Merge the pull request from `agent/security-fixes`. The required check cannot run in a private fork, so all six fixes go in together there. They were deployed to production first.

## Commands to resume

```
node --test --test-force-exit tests/pictures.test.mjs tests/public.test.mjs
```
