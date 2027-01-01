# Handoff: GHSA-99g4-2rjr-3g44

Branch: `agent/security-fixes` (was `sec/text-patterns` in the advisory's private fork)
Last updated: 2027-01-01 by builder (Claude Code)

## State

done, waiting for the owner's review

## Done so far

- Text patterns whose time grew with the square of the text now read it once: publishing, deleting a file, search results, equations and Notion pages (`server/public.ts`, `core/files.ts`, `core/search.ts`, `core/maths.ts`, `server/tools.ts`).
- An opening sign now ends the search for the one before it. In malformed text, such as `\[ \[ a \]`, the inner equation is the one that shows.

## Next steps, in order

1. Merge the pull request from `agent/security-fixes`. The required check cannot run in a private fork, so all six fixes go in together there. They were deployed to production first.

## Commands to resume

```
node --test --test-force-exit tests/long-text.test.mjs tests/maths.test.mjs
```
