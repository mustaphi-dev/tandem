# ADR-0027: Send a running summary in place of older messages

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (asked for it on 2026-12-26), builder (Claude Code)
- Issue: #136

## Context

A prompt holds 60,000 characters (ADR-0025). In a long chat, messages past the latest 20 were cut to 360 characters and the oldest dropped, so models forgot what was agreed. Every prompt also resent the whole chat.

## Options considered

1. **A running summary, updated after a round.** One extra call when enough new messages have built up. Later prompts are shorter.
2. **Search old messages for relevant ones.** Finds exact wording, but needs an index and misses a limit stated once, early on.
3. **Send more.** Costs more on every message and only moves the limit.

## Decision

Option 1, in `src/summary.ts`. When unsummarised chat passes 30,000 characters, the older part (up to 24,000 characters a round) is merged into the summary. The newest 12,000 characters, and always the latest round, are sent as written.

The summary is saved with the session as `{ text, through }`. `through` is the last message it covers. If that message is gone, the summary is ignored. Choosing another answer to a covered message removes it.

Included models use DeepSeek V3.2, as the comparison does (ADR-0021). For other accounts the first connected model writes it, on that account.

## Consequences

- Good: early facts, limits and rejected options stay in view. Prompts for long chats are about half as long.
- Bad, and accepted: a summary can miss or misstate a detail. The messages themselves are never changed. If the call fails, prompts are built as before.
- Bad, and accepted: a very long imported chat catches up over several rounds.
- Follow-up work: deleting a file (#147) must also remove a summary that covers it, because replies may have quoted it.

## Security and UK compliance impact

- The chat goes to a provider it already goes to. No new recipient.
- People are written as "Person" and files by name only, so account deletion does not leave a name behind unless someone typed it.
- The summary is AI-written from untrusted text, as replies are. It is a labelled field in the prompt and is never shown on a public page (tested).

## How we will know it was right

People stop repeating themselves in long chats. Revisit if replies contradict early messages.
