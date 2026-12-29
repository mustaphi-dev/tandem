# ADR-0052: The server numbers synthesis versions

- Status: accepted
- Date: 2026-12-29
- Deciders: owner (asked for the fix), builder (Claude Code)
- Issue: #231

## Context

Each browser gave a new version the next number it knew of. Two people in a shared session could pick the same one. The owner's save then failed, with its messages, on every retry. A guest's version was dropped while the server answered "saved". Any number was accepted, so one very high number could also stop later saves.

Two more faults could hide a message. A check counted messages in a separate read, and messages saved at the same moment could become visible out of order.

## Options considered

1. **Refuse a taken number and let the browser try again.** The browser decides, so a wrong or very high number still has to be handled everywhere.
2. **Limit how high a number may be.** Someone can still use the highest allowed one.
3. **The server chooses the number.** The browser suggests one and takes over what it gets back.

## Decision

Option 3. A save updates the session's row first, and that lock makes saves of one session take turns. The version then gets the number after the highest one saved or deleted (`insertVersion` in `server/database.ts`). The answer lists the numbers, and the browser renames its copies (`takeNumbers` in `src/storage.ts`).

- A version that is sent again keeps its number. It is the same version when the time matches and either the number or the tag and text match.
- Numbers from 1,000,000 up were sent before this change. They are passed over and not counted, and no number is given twice. The owner can delete such a version.
- The app picks its number when a version is added, not when writing it starts, so a version that arrives meanwhile cannot hide it.
- A check reports only the messages it returned. Saving a guest's messages takes the same lock, so messages appear in the order of their sequence.

## Consequences

- Good: no save fails or loses text because of a number.
- Good: no migration. Saved versions keep their numbers.
- Bad, and accepted: a version can change from v2 to v3 a moment after it is made, when someone else saved v2 first.
- Bad, and accepted: a tab opened before the release shows such a version twice until it is reloaded.
- Bad, and accepted: two versions of one session with the same millisecond and the same number count as one. The app makes a version only when a person clicks.
- Bad, and accepted: a guest's new version is dropped if its number was deleted by the owner since the guest's last check. Deletion wins (ADR-0039).

## Security and UK compliance impact

A guest can no longer stop the owner from saving. No new personal data.

## How we will know it was right

No failed saves with a duplicate key in the logs, and no reports of missing versions.
