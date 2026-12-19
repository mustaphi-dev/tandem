# Handoff: issue #60

Branch: `agent/60-ai-label`
Last updated: 2026-12-19 15:38 UTC by builder (Claude Code)

## State

done. PR #63 approved; the review's two should-fix items are made. Labelled `ready-for-owner`.

## Done so far

- `src/components/Transcript.tsx`: `AIBadge` shows the text "AI" (`aria-hidden`) plus `sr-only` text ", AI model" (read as "Sarah, AI model"). It appears right after the handle on every model reply (`Message` when the author is not `You` and the turn is not `manual`) and on `LiveReply`. `LiveReply`'s `useSyncExternalStore` now passes the same getter as its server snapshot, so the component can be rendered in tests (the browser behaves the same).
- `src/team.css`: one rule, `.ai-badge`, uses `--ink` text and a `--muted` border. Contrast: text is 16.17:1 (light) and 16.31:1 (dark); the border is 4.80:1 / 4.53:1 (light) and 7.24:1 (dark).
- `core/prompt.ts`: `instruction.reply` gains "If anyone asks whether you are a person, say you are an AI model." `instruction.synthesis` is unchanged.
- `tests/ai-disclosure.test.mjs`: 4 tests. Nine mutations were tried and each one fails the matching test, including the reviewer's R1 (badge moved after the role chip) and the screen-reader text without its comma.

## Next steps, in order

1. Owner merges PR #63.
2. #47 rebases onto this branch (both edit `instruction.reply` on the same line).

## Commands to resume

```
npm ci
node --test tests/ai-disclosure.test.mjs
npm test && npm run typecheck && bash scripts/check-adr.sh origin/main
```

## Tried and failed

- Rendering `LiveReply` with `renderToStaticMarkup` failed with "Missing getServerSnapshot" until the third argument was added.
- Running the full app needs `aws amplifygen3 local run` (Docker plus AWS sign-in), which was not run. The screenshots instead come from server-rendered `Transcript` markup with the app's CSS, opened in headless Chrome.

## Open questions

- Pre-existing and out of scope: `.live-badge` uses raw `#146f5b`, which is about 3:1 on the dark `--paper` (`#151515`). It may fail AA for small text in dark mode.
