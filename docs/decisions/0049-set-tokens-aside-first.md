# ADR-0049: Set tokens aside before an included model is called

- Status: proposed
- Date: 2026-12-29
- Deciders: owner (to accept), builder (Claude Code)
- Issue: #221

## Context

ADR-0032 gives each person a one-time allowance, with a daily limit for the whole site as a safety net. Use was recorded once, when a reply ended normally. Both limits should hold for every reply, however it ends and however many run at once.

## Options considered

1. **Set an estimate aside first, then correct it when the reply ends.** One balance for every running reply. Needs one short lock.
2. **Record at the end in every case.** Smaller, but replies that run at the same time still do not see each other.
3. **Limit how many replies a person can run at once.** Tandem asks several models in one round, so the limit would have to be loose.

## Decision

Option 1. `reserve()` in `server/bedrock.ts` checks both limits and adds the estimate in one transaction, under one Postgres advisory lock. The estimate is the prompt, 1,600 tokens per image and the longest answer allowed. `settle()` replaces it with the real count. A reply that ends early is counted from the steps that finished, the prompt and the text written so far, thinking included.

## Consequences

- Good: a limit can be passed by one reply at most, as before.
- Good: `settle()` only changes a row that exists, so a reply that ends after an account is deleted leaves nothing behind.
- Bad, and accepted: the usage chart shows the estimate while a reply runs. If the server stops in the middle of a reply, the estimate stays counted.
- Bad, and accepted: close to the limit, a reply can start with web search paused, because its own estimate counts.
- Bad, and accepted: every start of a reply waits for one lock, held for two short statements. Keep a running total per day if that ever queues.
- Bad, and accepted: early endings are an estimate, because the model gives no total for them.

## Security and UK compliance impact

Protects the AWS bill and everyone's share of the daily limit. No new personal data: the same row per person per day.

## How we will know it was right

The daily total in `tandem.usage` stays close to the tokens on the Bedrock bill.
