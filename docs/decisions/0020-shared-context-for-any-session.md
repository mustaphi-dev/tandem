# ADR-0020: Shared context is one note, and sessions assume no product

- Status: proposed
- Date: 2026-12-26
- Deciders: owner (asked for the change, to accept), builder agent (proposed)
- Issue: #126

## Context

Shared context was a form with Brief, Audience, Deliverable and Constraints that replaced the conversation. Each new session was stored with the format "Product brief", and all nine preset roles were about products or marketing. The owner wants a session to work for anything, with product roles as one option.

## Options considered

1. **One note, models and files in a panel; stored fields unchanged.** Pros: no migration, older sessions keep everything. Cons: two older fields still exist and are shown when filled.
2. **Merge the old fields into the note.** Pros: one field everywhere. Cons: rewrites people's text, and the total can pass the 8,000-character limit for invited editors.
3. **Restyle the form.** Pros: smallest change. Cons: keeps the product assumption the owner objected to.

## Decision

Option 1. The note is stored as `context.brief`. Audience and constraints appear only in sessions that already have them. Roles are set in the panel and no longer need both a name and a task. The synthesis format is chosen per session, beside the synthesis button, and every new session starts as "Summary" (amended in #128, which also removed the default from Settings at the owner's request). Four everyday roles join the presets.

## Consequences

- Good: a new session has nothing to fill in, and the chat stays usable while the panel is open.
- Bad, and accepted: a format can no longer be typed freely, only picked. A custom one that is already set stays in the list. A default format saved in Settings before #128 is no longer read.
- Existing sessions keep their format.

## Security and UK compliance impact

None. The same text goes to the same models and is stored in the same fields.

## How we will know it was right

`tests/context-limits.test.mjs` passes. Revisit if people ask for separate fields again.
