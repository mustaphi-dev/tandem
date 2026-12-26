# Handoff: issue #126

Branch: `agent/126-shared-context`
Last updated: 2026-12-26 20:18 UTC by builder (Claude Code)

## State

done

## Done so far

- Shared context is a panel beside the conversation (`src/components/Context.tsx`, `context.css`): one note, models with roles, files. It takes the synthesis panel's place while open (`showContext` in `src/store.ts`).
- The roles dialog and its top bar button are gone. The synthesis format is under "Write as" in the synthesis menu.
- New sessions default to "Summary". ADR-0020 (proposed) records the decision.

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
