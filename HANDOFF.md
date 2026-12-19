# Handoff: issue #46

Branch: `agent/46-search-relevance`
Last updated: 2026-12-19 14:50 UTC by builder (Claude Code)

## State

done

## Done so far

- `core/search.ts`: `searchQuery` drops stop words and question phrasing (short inline list) after removing @mentions and /commands, and splits on Unicode letters, marks and digits. `wikiResults(data, query)` keeps a result only if its title shares a keyword with the query (case-insensitive, trailing plural `s` ignored). `ponytail:` comment names the ceiling.
- `server/search.ts`: passes `q` to `wikiResults`. Nothing else changed.
- `tests/search.test.mjs`: the owner's question against the real Wikipedia titles (raw question and keyword query, recorded 2026-12-19) gives zero sources; "who won the 2022 world cup" keeps "2022 FIFA World Cup"; a Japanese query keeps "東京タワー" and drops "大阪城"; the old `searchQuery` test updated.
- Five mutations shown failing (filter removed, stop words kept, plural not ignored, ASCII-only words, no case folding).

## Next steps, in order

1. Review the PR for #46.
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

- A message made only of stop words (for example "what is it?") now gives an empty query, so `src/store.ts:575` skips the lookup without the "No sources matched" toast. `src/store.ts` was out of scope.
- Snippets show HTML entities such as `&#039;` and `&quot;` as text (seen in the real responses). `safeSources` strips tags only. Pre-existing; not in this issue.
