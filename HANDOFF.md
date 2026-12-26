# Handoff: issue #130

Branch: `agent/130-typewriter`
Last updated: 2026-12-26 22:08 UTC by builder (Claude Code)

## State

done

## Done so far

- The homepage message box types, holds and deletes each suggestion (`typed` in `src/home.ts`, `HomeBox` in `src/components/Welcome.tsx`). It stops on focus, with text, when paused and with reduced motion.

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
