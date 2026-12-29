# ADR-0023: Choose one answer to continue from

- Status: proposed
- Date: 2026-12-27
- Deciders: owner, builder (Claude Code)
- Issue: #132

## Context

Parallel answers now show side by side, and the owner asked for a "Use this one" button. The choice has to be saved, shared with collaborators and undone.

## Options considered

1. **Save the choice with the session's settings, as message ID → reply ID.** The other answers stay stored and come back with one click. Prompts and synthesis skip them.
2. **Mark the other replies as replaced (ADR-0022).** One mechanism, but it cannot be undone.
3. **Only highlight the chosen answer.** Later prompts would still carry the others, so "use this one" would not be true.

## Decision

Option 1, in `picks`. It is used only for messages sent in Parallel from now on. Older Parallel rounds keep their stacked layout.

## Consequences

- Good: undoable, shorter prompts after a choice, no migration.
- Bad, and accepted: in a shared session the last choice saved wins.
- Follow-up work: none.

## Security and UK compliance impact

None. Two message IDs per choice, saved with the session. The server limits how many a collaborator can send and their length.

## How we will know it was right

People choose an answer and carry on. Revisit if they mostly press "Show all answers".
