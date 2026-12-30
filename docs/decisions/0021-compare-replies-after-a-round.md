# ADR-0021: Compare replies after a round

- Status: proposed
- Date: 2026-12-26
- Deciders: owner, builder (Claude Code)
- Issue: #137
- Changed by ADR-0054: the card is made only in Parallel and shows only differences

## Context

Tandem's point is several models on one question, but their disagreements only showed inside a synthesis. The owner asked for a card that shows where they agree and differ after each round. That needs a model call and somewhere to keep the result.

## Options considered

1. **One extra call after the round, result kept with the session's settings, by the ID of the round's last reply.** Replies are untouched, prompts are unaffected and old clients ignore it. The map is rewritten with each save, so it is capped at 40 rounds.
2. **Save the card as a message.** Messages are append-only and already shared, but every reader of messages (prompts, export, synthesis, sharing) would have to skip it.
3. **Ask each model to state its position in its reply.** No extra call, but models answering in Parallel cannot see each other.
4. **Do nothing.** The main feature stays hidden.

## Decision

Option 1. The call runs after the round, never blocks the next message, is tried once and fails silently. It is skipped unless two different models each wrote at least 120 characters. Only names of models that replied in the round are kept.

Included models use DeepSeek V3.2. On 2026-12-26 the same four made-up rounds were given to Nova 2 Lite, GPT-OSS 120B and DeepSeek V3.2. DeepSeek named the main conflict each time, and in one of two runs placed all three models on it. Nova credited a model with a view it did not hold. GPT-OSS used about twice the tokens. DeepSeek took 2.5 to 6 seconds and 360 to 530 tokens. Four rounds is a small sample. A round answered only by a person's own account is compared by the first model that replied.

## Consequences

- Good: disagreements show at once, with who holds them and a way to settle them.
- Bad, and accepted: about 400 to 3,000 more tokens per full round from the same allowance. The comparison can be wrong, so it is labelled AI and each name links to the reply.
- Follow-up work: none.

## Security and UK compliance impact

No new recipient or data type: the same replies go to an account that already took part in the round. In Parallel with accounts from different providers, the first model's account receives the other answers, as it already does on the next turn. Collaborators with edit access can add cards; the server checks their shape and size. Text is shown as plain text. The card carries the AI label (EU AI Act Art 50).

## How we will know it was right

People press "Settle this". Revisit if cards are often wrong or the daily allowance runs out sooner.
