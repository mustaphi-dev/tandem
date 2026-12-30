# ADR-0032: One million included tokens per person, once

- Status: accepted
- Date: 2026-12-27
- Deciders: owner (chose the amount), builder (Claude Code)
- Issue: #166

## Context

Included models cost Tandem money. Each person had 300,000 tokens a day, about $5.40 a month at worst. People can now connect their own OpenRouter account (ADR-0029), so running out no longer ends their use.

## Options considered

1. **1,000,000 tokens, once.** About $0.60 per person in total, an estimate from AWS's US prices.
2. **Keep the daily allowance.** Kinder to people without an account, but the cost never ends.
3. **A monthly allowance.** In between, with the same open-ended cost.

## Decision

Option 1. All use recorded in `tandem.usage` counts, including use before this change. The daily limit for the whole site stays as a safety net, with its own message. `TANDEM_USER_TOKENS` replaces `TANDEM_DAILY_TOKENS`.

## Consequences

- Good: the cost of one person has a ceiling.
- Bad, and accepted: someone who runs out and has no OpenRouter credit cannot continue. A new email address, or deleting the account and signing up again, gives a fresh million.
- `tandem.usage` rows now decide the allowance, so a retention job must not delete them while the account exists.
- Follow-up work: none.

## Security and UK compliance impact

The usage rows are kept for the life of the account. The privacy notice (#20) must say so. Any page that promises a free allowance must say it is given once.

## How we will know it was right

People who run out connect an account rather than leave.

## Amendment, 2026-12-29 (#225)

`TANDEM_USER_TOKENS` and `TANDEM_GLOBAL_DAILY_TOKENS` accept 0, which turns the included models off. An empty setting uses the default. So does a value that is not a number or is below 0, and the server log names that setting. Stopping every reply because of a typing mistake was rejected: it would take the site down for people who did nothing wrong.
