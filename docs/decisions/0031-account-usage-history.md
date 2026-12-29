# ADR-0031: A daily token count for connected accounts

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (asked for it), builder (Claude Code)
- Issue: #162

## Context

Settings shows 30 days of use, but only for included models. OpenRouter gives a key's current totals, not a history by day.

## Options considered

1. **A new table, `account_usage`, filled as replies pass through the server.** Exact, because OpenRouter ends every stream with its token total.
2. **An account column on `usage`.** One table, but that one decides the daily allowance and feeds deletion records, so a mistake there would let people overspend or lock them out.
3. **Save OpenRouter's running total once a day.** Needs a scheduled job and each person's key.

## Decision

Option 1. The count is saved just before the reply ends. If saving fails, the reply still arrives.

## Consequences

- Good: the chart shows every account. The allowance code is unchanged.
- Bad, and accepted: history starts on the day this ships. A reply stopped early is not counted, though OpenRouter may bill it. OpenRouter's own page stays the record for billing.
- Follow-up work: none.

## Security and UK compliance impact

Stores an account id, a day and a number, and no message content. Deleted with the account. The privacy notice (#20) should list it with the existing usage counts.

## How we will know it was right

Counts match OpenRouter's activity page for finished replies.
