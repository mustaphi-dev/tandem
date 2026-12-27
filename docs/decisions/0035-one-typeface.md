# ADR-0035: One typeface, and one sentence on the landing page

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (asked for a simpler landing page), builder (Claude Code)
- Issue: #175

## Context

The landing page showed a slogan and a message box, and never said what Tandem does. One word of its headline was in Fraunces italic, the only use of that font apart from the sign-in and recovery headings.

## Options considered

1. **One typeface, one plain sentence, fewer characters.** Quicker to understand and one font file less.
2. **Add sections below** (features, steps, questions). More to read, and the owner asked for a single simple page.
3. **Keep it.** Visitors still have to guess.

## Decision

Option 1. The violet stays on the last word. `@fontsource/fraunces` is removed.

## Consequences

- Good: a first-time visitor learns what Tandem does without scrolling.
- Bad, and accepted: the headings have less flourish.
- Follow-up work: none.

## Security and UK compliance impact

None. The sentence describes a feature that exists: the "Where they differ" card.

## How we will know it was right

Someone new can say what Tandem does after seeing only this page.
