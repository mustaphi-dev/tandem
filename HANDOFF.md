# Handoff: issue #137

Branch: `agent/137-agree-and-differ`
Last updated: 2026-12-26 22:30 UTC by builder (Claude Code)

## State

done

## Done so far

- After a round, `compareReplies` in `src/compare.ts` makes one model call and `src/components/Compare.tsx` shows the card. Saved in `session.comparisons` (ADR-0021).
- This branch also holds #130 (PR #131), which was not merged yet.

## Next steps, in order

1. Review the PR. Owner accepts ADR-0018 to ADR-0021, then rebuild `docs/INTERVIEW.md`.
2. Build #132 to #136, in the order the owner prefers.
3. #16 and #27 conflict with `main`.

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
