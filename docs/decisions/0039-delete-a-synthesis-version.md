# ADR-0039: Delete a synthesis version

- Status: proposed
- Date: 2026-12-28
- Deciders: owner (asked for it), builder (Claude Code)
- Issue: #189

## Context

Versions of a synthesis could only be added. Someone who saved something by mistake had to delete the whole session.

## Options considered

1. **Hide a version.** Simple, but the text stays in the database after someone chose "Delete".
2. **Delete the row and count again.** Versions change number, so "Restored v2" and open tabs point at the wrong text.
3. **Delete the row and keep its number.** A list of deleted numbers stays on the session.

## Decision

Option 3. Only the session's owner can delete, one version at a time, after a confirm step. The session gets a new revision, so an older tab can't save the version back. Shared tabs drop it on their next check. A new version takes the next number that was never used, and saves send versions by number instead of by count. Pictures only that version used go with it. The public page of a synthesis (ADR-0037) goes with the last version, because no button would be left to unpublish it.

## Consequences

- Good: "Delete" means deleted, and other versions keep their names.
- Bad, and accepted: numbers have gaps. A page published from a deleted version stays public while other versions exist, until it is updated or unpublished.

## Security and UK compliance impact

Helps with the right to erasure: people can remove one text without losing the session. Database backups keep it until they expire.

## How we will know it was right

Nobody asks how to get rid of a saved version.

## Amendment, 2026-12-29 (#266): a page that is being published during the delete

Publishing read the versions first and stored the page later, so it could store the page of a synthesis whose last version had just been deleted. Nothing was left to unpublish it from. Publishing a synthesis now stores the page only if the versions are still the ones it read. If not, it reads them again, three times at most. So a version that is saved in between is on the page.

- Each kind of page checks only what it shows: a synthesis its versions, a session its messages (ADR-0004). Checking both for both made publishing give up in busy sessions.
- A session's page can still show a synthesis version that was deleted meanwhile, as it does when the version is deleted later. The owner can update it or turn it off.
- Pages left behind before this change are not repaired.
