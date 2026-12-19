# Handoff: issue #48

Branch: `agent/48-session-titles`
Last updated: 2026-12-19 14:55 UTC by builder (Claude Code)

## State

done (PR open, waiting for review)

## Done so far

- `src/title.ts` (new): `titlePrompt`, `cleanTitle`, `titleModel`, `suggestTitle`. One call through the existing `request('reply')` and `readStream`, 20 s time limit, no retry, `''` on any failure.
- `src/store.ts` `begin`: remembers the `titleFrom` fallback (only for a `'New session'` title and `!s.guest`). After the first reply without an error is saved, calls `suggestTitle` once in the background. Applies the result only if it is not empty, `s.title` still equals the fallback and the session still exists, then saves. One import line added at the top of the file.
- `tests/session-title.test.mjs` (new): 12 tests (18 with subtests). Eleven deliberate breaks each fail at least one test (list in the PR).

## Next steps, in order

1. Review the PR.
2. Add the privacy notice sentence to #20 / PR #27 (text in the #48 comment).
3. Owner or planner: decide whether an ADR is needed for the AI Act category (eu-law.md "agent rule"); the issue says no ADR.
4. Check the owner's ADE question in the running app and paste the real title.

## Commands to resume

```
npm ci
node --test tests/session-title.test.mjs
npm test
npm run typecheck
bash scripts/check-adr.sh origin/main
```

## Tried and failed

- The first "titled once" test used one model, so removing `fallback = ''` passed. It now sends the first message to two models.

## Open questions

- An ADR for the AI Act category (see step 3).
