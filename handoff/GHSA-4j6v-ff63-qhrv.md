# Handoff: GHSA-4j6v-ff63-qhrv

Branch: `agent/security-fixes` (was `sec/editor-images` in the advisory's private fork)
Last updated: 2027-01-01 by builder (Claude Code)

## State

done, waiting for the owner's review

## Done so far

- The synthesis editor shows a picture from outside as a link, and HTML as text (`markdownToHtml` in `src/draft-markdown.ts`). Before, opening a draft loaded the picture from its address.
- If someone then edits and saves that synthesis, the link is what is saved.

## Next steps, in order

1. Merge the pull request from `agent/security-fixes`. The required check cannot run in a private fork, so all six fixes go in together there. They were deployed to production first.

## Commands to resume

```
node --test --test-force-exit tests/draft-markdown.test.mjs
```
