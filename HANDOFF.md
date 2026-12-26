# Handoff: issue #128

Branch: `agent/128-format-and-usage`
Last updated: 2026-12-26 20:44 UTC by builder (Claude Code)

## State

done

## Done so far

- The synthesis format is chosen per session beside the synthesis button (`FormatPicker` in `src/components/SynthesisAction.tsx`). It is gone from Settings, and a saved default is no longer read (`preferences` in `src/session.ts`).
- Today's tokens show above the sidebar divider (`src/components/Usage.tsx`), read from the existing `/api/usage`.

## Next steps, in order

1. Review the PR. Owner accepts ADR-0018, ADR-0019 and ADR-0020, then rebuild `docs/INTERVIEW.md`.
2. #16 and #27 conflict with `main` since #125 merged.

## Commands to resume

```
npm ci
npm test
npm run typecheck
npm run build
```

## Tried and failed

- `npm run dev` serves a blank page (known: `installed-resolve` in `vite.config.ts`).

## Open questions

- `src/components/DraftToolbar.tsx` is not imported by the app. Remove it in its own issue?
