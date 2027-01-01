# Handoff: GHSA-fcm3-9rjf-cw47

Branch: `sec/picture-tag`, in the advisory's private fork
Last updated: 2027-01-01 by builder (Claude Code)

## State

done, waiting for the owner's review

## Done so far

- A `<picture>` or `<source>` tag in a message or synthesis is dropped (`tagNames` in `src/components/Markdown.ts`). A browser takes a `<source>` before the `<img>` beside it, and its address was not checked against the rule that only the app's own pictures load.

## Next steps, in order

1. Merge from the advisory's page.

## Commands to resume

```
node --test --test-force-exit tests/draft-tools.test.mjs
```
