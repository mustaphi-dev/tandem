# ADR-0051: The server lists the session fields a guest receives

- Status: proposed
- Date: 2026-12-29
- Deciders: owner (to accept), builder (Claude Code)
- Issue: #223

## Context

The privacy notice says which parts of a shared session guests see. The choice was made in the browser (`guestFields` in `src/storage.ts`). It belongs on the server.

## Options considered

1. **A list of fields to send, on the server.** A new field stays with the owner until someone adds it to the list.
2. **The browser's list of fields to hide, on the server too.** One list for both, but a new field is shared unless someone remembers to hide it.
3. **Separate columns for private fields.** Cleaner, and needs a migration of every session.

## Decision

Option 1. `readShared()` in `server/sharing.ts` sends viewers the conversation, models, Shared context and choices. Editors also get the open draft and the synthesis under review. The owner gets everything.

## Consequences

- Good: private by default, and it matches the privacy notice.
- Good: the owner's pin is no longer sent. Guests have pins of their own.
- Bad, and accepted: a new field that guests need must be added to the list, or they will not see it.
- The browser keeps its own list. It does no harm, and it covers a page loaded before a deploy.

## Security and UK compliance impact

Data minimisation (UK and EU GDPR Art 5(1)(c)). The privacy notice does not change.

## How we will know it was right

A test saves every kind of field, plus one nobody has listed, and checks what each role receives.
