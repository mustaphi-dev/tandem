# Handoff: issue #46

Branch: `agent/46-search-relevance`
Last updated: 2026-12-19 15:05 UTC by builder (Claude Code)

## State

done

## Done so far

- `core/search.ts`: `searchQuery` drops stop words and question phrasing (short inline list) after removing @mentions and /commands, and splits on Unicode letters, marks and digits. `wikiResults(data, query)` keeps a result only if its title shares a keyword with the query (case-insensitive, trailing plural `s` ignored). `ponytail:` comment names the ceiling.
- `server/search.ts`: passes `q` to `wikiResults`. Nothing else changed.
- `tests/search.test.mjs`: the owner's question against the real Wikipedia titles (raw question and keyword query, recorded 2026-12-19) gives zero sources; "who won the 2022 world cup" keeps "2022 FIFA World Cup"; a Japanese query keeps "東京タワー" and drops "大阪城"; the old `searchQuery` test updated.
- Five mutations shown failing (filter removed, stop words kept, plural not ignored, ASCII-only words, no case folding).
- Review fixes (PR #51 should-fix 1 and 2): `wikiResults` also matches the words of Wikipedia's `searchinfo.suggestion` ("Shakespere" keeps "William Shakespeare"; the owner's suggestion "trentino aces developers" brings back nothing). Match keys are folded with NFKD and combining marks removed ("İstanbul nüfusu" keeps the Istanbul pages, "Zürich" matches "Zurich"). New test: a title made only of stop words is not a match (catches the reviewer's R1 break). 4 new breaks shown failing.

## Next steps, in order

1. Owner review of PR #51 (label `ready-for-owner`).
2. The live-search build issue (blocked on #45) can now start from `core/search.ts`; replace the keyword-overlap filter with the provider's relevance score then.

## Commands to resume

```
npm ci
node --test tests/search.test.mjs
npm test
npm run typecheck
bash scripts/check-adr.sh origin/main
```

## Tried and failed

- `npx prettier --write` with default options rewrites whole files (semicolons, double quotes). Use `--no-semi --single-quote --print-width 120`; even then one line in `safeSources` differs from main, so leave it as main has it.

## Open questions

- Out of scope, the planner files issues: short or stop-word-only queries skip the lookup without a toast (`src/store.ts:575`); HTML entities in snippets (`safeSources` strips tags only).
- A wrong suggestion can still add a weak match if a title happens to contain its word (for example a page titled "Aces"). Named in the `ponytail:` comment.
