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

## Amendment, 2026-12-27 (#159)

A file was whole only on the message it came with. Six replies later it was cut to 1,500 characters, and models dropped parts of it and made up others. A message with a file now keeps up to 20,000 characters of it on every later message, also after older messages are summarised. A chat about a long file costs up to about 5,000 tokens more per reply. Models are also told to state only what the files or the person say about that person, and in Parallel to do the work themselves.

## Security and UK compliance impact

None. The same content goes to the same recipient.

## How we will know it was right

Fewer people run out of tokens than complain that a model missed part of a file. Revisit if daily use nears the site-wide limit.

## Amendment, 2027-01-01 (#302)

The owner does not want messages cut. A prompt now holds 120,000 characters. Measured with all 16 included models: each reads that much, about 28,000 tokens in English. In Chinese it is up to 137,000 tokens, and each reads that too. The message box no longer stops at 25,000 characters.

- Bad, and accepted: a long chat uses the daily allowance of the included models faster. A connected model with a small context window can refuse a very long chat.

## Amendment, 2027-01-01 (#317)

This limit now holds for the included models only. A connected model gets what it can read (ADR-0066).
