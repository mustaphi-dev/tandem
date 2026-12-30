# ADR-0034: Who answers first is set in each session only

- Status: superseded by ADR-0054
- Date: 2026-12-27
- Deciders: owner (asked to remove it if it cannot follow the session), builder (Claude Code)
- Issue: #172

## Context

Settings had a default "First to respond". It did nothing when that model was not in the session, and nothing said so. Shared context already has "Answers first", which lists only the models in the session.

## Options considered

1. **Remove the default.** One place to set it, and it always applies.
2. **Add the default model to every new session.** It would add a model the person did not choose there, sometimes one they pay for.
3. **Show a warning when the model is missing.** More text for a setting few need.

## Decision

Option 1. A default saved earlier is ignored, the same as the default format before it.

## Consequences

- Good: the setting cannot silently do nothing.
- Bad, and accepted: someone who always wants the same model first picks it first, or sets it in each session.
- Follow-up work: none.

## Security and UK compliance impact

None. One saved preference is no longer read.

## How we will know it was right

No one asks for the default back.
