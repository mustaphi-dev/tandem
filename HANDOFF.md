# Handoff: issue #70

Branch: `agent/70-shared-turn-authors`
Last updated: 2026-12-19 16:40 UTC by builder (Claude Code)

## State

done (PR #72 changes addressed, waiting for re-review; `changes-requested` left on for the reviewer)

## Done so far

- `server/sharing.ts` `appendTurns`: stores a turn only if `author === 'You'` (stamped with the sender), `manual === true`, or `author` equals a handle in the saved `metadata.team` ignoring ASCII case only. Others are skipped. One `console.warn` with the count and the session id.
- `server/api.ts` `POST /shared/:owner/:id/turns`: answers `200 { saved: true, skipped: n }`.
- `src/storage.ts` guest sync: `/draft` before `/turns`. Only a 400 refusal of the draft lets the turns go anyway (error thrown after them). Any other draft failure (network, 502/503/504) rethrows before the turns, so the retry still sends the draft first (review Blocking 1).
- `tests/sharing.test.mjs`: 6 new tests (allow-list, hostile authors incl. `manual: 1`, "Former member", add-and-ask order, refused 400 draft, 503 draft then retry). Setup team now holds `GPT`.
- `docs/decisions/0012-shared-turn-authors.md` (proposed), with a table deciding each hostile author.

## Next steps, in order

1. Re-review of PR #72.
2. Owner accepts ADR-0012, then rebuild `docs/INTERVIEW.md` (interview-explainer reads accepted ADRs only).
3. Follow-up issues (planner): other forgeable turn fields; server-reserved handles; importer stamp on `manual` turns; stale owner save drops a guest's team change (S1); brief limit mismatch between `PUT /records` and `/draft` (S2).

## Commands to resume

```
npm ci
node --test tests/sharing.test.mjs
npm test
npm run typecheck
bash scripts/check-adr.sh origin/main
```

## Tried and failed

- Catching every `/draft` error (head 4ecf7de): a 503 then posted the reply against the old team, it was skipped and the cursor moved past it. Now only 400 continues.
- Strict draft-first order (no `.catch`): an owner's brief over 8000 characters makes every guest `/draft` a 400, which then blocked all guest turns. Test "a draft the server refuses does not hold back a guest's turns" covers it.

## Open questions

- The owner's routine save can overwrite a guest's new team (saveDraft does not bump revision), so that model's reply is skipped. Recorded in ADR-0012, fix in a follow-up.
- A reply from a model removed from the team in the same sync (or removed by the owner meanwhile) is skipped. ADR-0012 accepts it; revisit if the skip log shows it.
