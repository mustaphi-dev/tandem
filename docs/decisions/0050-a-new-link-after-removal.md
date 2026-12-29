# ADR-0050: Change the invite link when access is taken away

- Status: proposed
- Date: 2026-12-29
- Deciders: owner (to accept), builder (Claude Code)
- Issue: #222

## Context

A session has one invite link, and anyone with it can join. The owner can also remove a person, or change them from editor to viewer. That choice should last until the owner changes it.

## Options considered

1. **Replace the link in the same step.** No new table. The owner sends the new link to anyone who has not joined yet.
2. **Keep a list of removed people.** The link stays the same, but a second account gets round the list, and it stores data about people who left.
3. **One link per person.** Exact, but a new way of sharing.

## Decision

Option 1. `removeMember()` and `setRole()` in `server/sharing.ts` change the link in the same transaction as the access. Making a viewer an editor, or a change that takes nothing away, keeps the link. `join()` locks the invite, so it cannot use a link that is being replaced.

A message tells the owner that there is a new link to copy.

## Consequences

- Good: people who already joined keep their access. Membership does not depend on the link.
- Bad, and accepted: someone who was sent the old link and has not joined needs the new one.
- Unchanged: a person who leaves by themselves can come back with the same link. A viewer who opens the link after the owner sets it to edit becomes an editor.
- Not covered: people removed before this change may still know the current link. Stopping sharing and starting again replaces it.

## Security and UK compliance impact

Access to other people's messages and files ends when the owner says so (UK and EU GDPR Art 32). No new personal data.

## How we will know it was right

Nobody returns to a session after being removed, unless the owner sends them the new link.
