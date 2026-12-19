# Handoff: issue #28

Branch: `agent/28-last-visit`
Last updated: 2026-12-19 11:22 UTC by builder (Claude Code)

## State

done (PR open, waiting for review)

## Done so far

- `migrations/20261219130000_last_visit.sql`: `tandem.last_visit (owner text primary key, day date not null)`,
  index on `day`, RLS on. Backfill: every owner in `sessions`, `accounts`, `usage` and every
  `members.member` gets today's UTC date (wider than the issue's `sessions` only; see ADR-0005).
- `server/activity.ts`: `recordVisit(db, owner, today)`. Forward-only upsert, per-process cache
  (a `Set` for the current day), cache entry dropped on a failed write.
- `server/runtime.ts`: calls `recordVisit` after `identify` and `connect` for signed-in users,
  not awaited; errors logged by name only.
- `tests/activity.test.mjs`: 11 tests (incl. parallel first visits → one write, review finding 2), `memoryDatabase`, no live database. Each guarded line was
  removed in turn and a test failed (results in the PR).
- `docs/decisions/0005-last-visit.md` (status: proposed).

## Next steps, in order

1. Reviewer: review the PR.
2. Owner: accept ADR-0005. Then rebuild `docs/INTERVIEW.md` with `interview-explainer` (not in this
   issue's file list).
3. #20 / PR #27: the privacy notice should list the last-visit date and its purpose.
4. #24 adds `tandem.last_visit` to account deletion; #29 builds the sweep on this table.

## Commands to resume

```
git worktree add ../wt-28 agent/28-last-visit && cd ../wt-28 && npm ci
node --test tests/activity.test.mjs
npm test && npm run typecheck
bash scripts/check-adr.sh origin/main
```

## Tried and failed

- PGlite's `query()` takes one statement at a time, so the backfill test splits the migration on
  `;` at line ends before running it again.

## Open questions

- Does Amplify Gen 3 compute freeze the Node process between requests? If it does, the
  fire-and-forget write finishes on the next request or is lost (ADR-0005, Consequences).
