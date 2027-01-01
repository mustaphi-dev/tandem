# Handoff: GHSA-mjfq-8mrc-3v9p

Branch: `agent/security-fixes` (was `sec/session-size` in the advisory's private fork)
Last updated: 2027-01-01 by builder (Claude Code)

## State

done, waiting for the owner's review

## Done so far

- Guests can no longer add to a session that holds 25 MB of text (`guestLimit` in `server/sharing.ts`, ADR-0070). They see that the session is full, and can still read and delete. The owner has no limit.
- Before, a guest who can edit could add so much that the owner's Tandem would no longer open, because all sessions load at once.

## Next steps, in order

1. Merge the pull request from `agent/security-fixes`. The required check cannot run in a private fork, so all six fixes go in together there. They were deployed to production first.

## Commands to resume

```
node --test --test-force-exit tests/sharing.test.mjs
```
