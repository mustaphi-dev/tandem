# ADR-0033: Remember on the account that help was opened

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (asked for the dot), builder (Claude Code)
- Issue: #168

## Context

A dot on the help button points new users to the quick guide and shortcuts. It has to stop once they have opened help.

## Options considered

1. **A yes/no value with the person's settings.** The dot stays gone on every device. No migration, because settings are saved as one record.
2. **In the browser only.** The dot returns on each new device and after clearing the browser.
3. **Hide it after a number of days.** People who come back later would miss it.

## Decision

Option 1. The dot stays until help is opened. Accounts from before this change see it once too.

## Consequences

- Good: seen once per person.
- Bad, and accepted: someone who never opens help always has a small dot.
- Follow-up work: none.

## Security and UK compliance impact

One yes/no setting that supports a feature the person sees. It is not used for tracking, and it is exported and deleted with the account.

## How we will know it was right

No one asks how to remove the dot.
