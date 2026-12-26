# ADR-0018: One set of design tokens for the signed-in workspace

- Status: proposed
- Date: 2026-12-26
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #124

## Context

Workspace styles held their own greys, purples and font sizes. Dark mode was about 350 lines of per-selector overrides in `src/theme.css`, so each new component had to be coloured twice. Shared context had no reading width. The accent colour was used for selection, badges, notes, menus and buttons at once.

The design-system skill asks for the type scale, palette, icon set and component library to be recorded in an ADR.

The same change edits `src/session.ts`, which the ADR check lists as a risky path. That edit only adds `sessionGroups()`, which puts sidebar rows under date headings, and `readView()`, which reads the sidebar's display setting (closed sections and sort order) from this browser's `localStorage`. It does not touch sign-in, server sessions, access or storage.

## Options considered

1. **Extend the existing CSS variables**: light values in `:root`, dark values under `[data-theme='dark']`, and components use names only. Pros: no dependency, small dark theme. Cons: every workspace stylesheet had to be rewritten once.
2. **Adopt Tailwind or a component kit**: Pros: ready-made scales. Cons: a major dependency and a second styling system beside plain CSS.
3. **Do nothing**: each restyle keeps needing matching dark overrides, and screens keep drifting apart.

## Decision

Extend the existing CSS variables and make workspace styles use only those names for colour. Keep Inter, Lucide icons, Radix and plain CSS.

## Why

It removes the double colouring with no new dependency, and contrast can be tested on the token pairs.

## Consequences

- Good: a new component works in both themes without a dark rule. The accent is kept mainly for send, links, focus and switched-on controls.
- Bad, and accepted: a large one-off diff. Raised dark surfaces need their own hover values. The landing page's slash-command list changes too, because it is the same component.
- Follow-up work: #16 and #27 touch some of the same files and will probably need a rebase.

## Security and UK compliance impact

No change to attack surface, personal data, cookies or payments. Accessibility: text pairs are tested at 4.5:1, and tick-box edges and focus rings at 3:1. Text field edges are fainter than 3:1 and do not change on focus, at the owner's request; the caret shows the active field. AI labels on model replies stay.

## How we will know it was right

`tests/contrast.test.mjs` passes in both themes and fails if a workspace stylesheet adds its own hex colour. Revisit if a screen needs a colour the tokens cannot express.
