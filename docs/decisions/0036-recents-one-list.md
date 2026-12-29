# ADR-0036: Recents is one list, without date headings

- Status: accepted
- Date: 2026-12-28
- Deciders: owner (asked to remove the groups), builder (Claude Code)
- Issue: #181

## Context

Recents could be sorted by "Group by date", which added headings such as "Yesterday" and "Previous 7 days". The owner asked for no groups.

## Options considered

1. **Remove the option.** Recents is always one list, by last update or by name.
2. **Keep it as a choice that is off by default.** It already was, and the headings were still unwanted.

## Decision

Option 1. A browser that saved "Group by date" goes back to "Last updated".

## Consequences

- Good: a shorter sidebar, and less code.
- Bad, and accepted: nothing in the sidebar says how old a session is.
- Follow-up work: none.

## Security and UK compliance impact

None. The setting stays in the browser, and no session data changes.

## How we will know it was right

No one asks for the headings back.
