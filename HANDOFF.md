# Handoff: issue #70

Branch: `agent/70-shared-turn-authors`
Last updated: 2026-12-19 15:56 UTC by builder (Claude Code)

## State

done (PR open, waiting for review and for the owner to accept ADR-0012)

## Done so far

- `server/sharing.ts` `appendTurns`: stores a turn only if `author === 'You'` (stamped with the sender), `manual === true`, or `author` equals a handle in the saved `metadata.team` ignoring ASCII case only. Others are skipped. One `console.warn` with the count and the session id.
- `server/api.ts` `POST /shared/:owner/:id/turns`: answers `200 { saved: true, skipped: n }`.
- `src/storage.ts` guest sync: `/draft` before `/turns`. A refused draft no longer holds back the turns; its error is thrown after them (requeue as before).
- `tests/sharing.test.mjs`: 5 new tests (allow-list, hostile authors, "Former member", add-and-ask order, refused draft). Setup team now holds `GPT`.
- `docs/decisions/0012-shared-turn-authors.md` (proposed), with a table deciding each hostile author.

## Next steps, in order

1. Review of the PR. The `.catch` in `src/storage.ts` goes slightly past "order only"; the PR explains why.
2. Owner accepts ADR-0012, then rebuild `docs/INTERVIEW.md` (interview-explainer reads accepted ADRs only).
3. Follow-up issues for other forgeable turn fields (`live`, `role`, `request`, `error`, `takeaway`, `by`/`byId` on non-You turns).

## Commands to resume

```
npm ci
node --test tests/sharing.test.mjs
npm test
npm run typecheck
bash scripts/check-adr.sh origin/main
```

## Tried and failed

- Strict draft-first order (no `.catch`): an owner's brief over 8000 characters makes every guest `/draft` a 400, which then blocked all guest turns. Test "a draft the server refuses does not hold back a guest's turns" covers it.

## Open questions

- A reply from a model removed from the team in the same sync (or removed by the owner meanwhile) is skipped. ADR-0012 accepts it; revisit if the skip log shows it.
