# ADR-0025: Allow 60,000 characters in a prompt

- Status: accepted
- Date: 2026-12-27
- Deciders: owner (approved 2026-12-27), builder (Claude Code)
- Issue: #144

## Context

Every prompt was cut at 24,000 characters. A PDF can now hold 50,000 (ADR-0024), so models read only part of it and nobody was told.

## Options considered

1. **60,000 characters.** One full document fits with the question. About 15,000 tokens for each model that replies.
2. **100,000 characters.** Room for two documents, but about four full-size messages a day with three models.
3. **Keep 24,000.** Cheapest, and documents stay cut.

## Decision

Option 1, in `BUDGET` (`core/prompt.ts`). Room kept for the chat beside a large file grows from 6,500 to 16,000 characters, and more recent messages are kept in full.

## Consequences

- Good: a full document is read on its first message. Short chats cost the same as before.
- Bad, and accepted: long chats use the 300,000-token daily allowance faster, about 6 full-size messages with three models instead of 16. The allowance and the site-wide limit still cap the cost.
- Follow-up work: no Tandem limit for people's own accounts, with OpenRouter (#10). Summaries of older messages (#136).

## Security and UK compliance impact

None. The same content goes to the same recipient.

## How we will know it was right

Fewer people run out of tokens than complain that a model missed part of a file. Revisit if daily use nears the site-wide limit.
