---
name: design-system
description: Set up or apply a consistent design system for any UI: type scale, fonts, colour tokens for light and dark mode, spacing, targets, icons, motion, and standard UX patterns, including chat and AI interfaces. Use before building any screen, when adding a component, when reviewing UI for slop, and when a project has no tokens yet.
---

# Design system

Good interfaces feel calm because a few rules are applied everywhere. Slop comes from skipping the rules: random sizes, too many colours, huge headings, mixed icon sets, effects with no purpose.

This skill gives the rules. For marketing sites and landing pages, also run `web-design-toolkit` for visual direction and motion.

## Step 0: Research first

For any new screen or flow, run `ui-research` first, or read its brief in `docs/research/` if one exists. Do not design from memory.

## Step 1: Find or create the tokens

1. Look for an existing design system in the repo (CSS variables, Tailwind theme, a `tokens` file). If one exists, use it. Do not add a second one.
2. If none exists, copy `references/tokens.css` into the project and adapt the accent colour to the brand. Run the contrast check in `references/color-and-dark-mode.md` after any colour change.
3. Record the choice in an ADR: fonts, scale, palette, icon set, component library.

## Step 2: Apply the rules

Read the reference file for the part you are working on. Do not read all of them every time.

| Working on | Read |
|---|---|
| Text, headings, fonts | `references/typography.md` |
| Colours, dark mode, text on coloured backgrounds | `references/color-and-dark-mode.md` |
| Layout, spacing, sizes of buttons and inputs | `references/layout-and-spacing.md` |
| Icons | `references/icons.md` |
| Animation and transitions | `references/motion.md` |
| Forms, navigation, empty states, errors, loading | `references/ux-patterns.md` |
| Chat, assistant or AI features | `references/ai-interfaces.md` |
| Any text on screen: titles, labels, buttons, errors, empty states | `references/ui-copy.md` |

## Step 3: Check before calling it done

- [ ] Every size, colour, radius and spacing value comes from a token. No raw hex values or one-off pixel sizes in components.
- [ ] Text contrast passes in light and dark mode (run the check, paste the output).
- [ ] At most 2 font families (one for UI and text, optionally one mono). At most 3 weights in use.
- [ ] Headings follow the scale. In app UI, no heading above the largest app size in `typography.md`.
- [ ] One icon set, one stroke width, one size per context.
- [ ] Interactive targets meet the size rule in `layout-and-spacing.md`.
- [ ] Visible focus style on every interactive element.
- [ ] Animations respect `prefers-reduced-motion`.
- [ ] Every piece of text passes the delete test in `ui-copy.md`. No explanatory paragraphs on app screens.
- [ ] Screenshots at 375px and 1280px wide, light and dark, attached to the PR. If you cannot render, say so.

## Slop signals to remove

- Purple-to-blue gradients, glows and glass effects used as decoration with no meaning.
- Hero or page titles so large they push the main action below the fold.
- Everything centred. Body text should be left-aligned in left-to-right languages.
- Emoji used as icons or bullet points.
- Cards inside cards inside cards, each with its own shadow.
- More than one accent colour competing for attention.
- Grey text so light it fails contrast, used to look "minimal".
- Generic copy ("Unlock your potential", "Seamless experience").
- Text explaining what the UI should make obvious: welcome paragraphs, subtitles that repeat the title, tooltips on obvious buttons.
- Placeholder logos, fake stats and fake testimonials.

## Reference preview

`references/preview/sample.html` is a small app screen built only from `tokens.css`. The PNGs next to it show it in light and dark mode at desktop and phone widths. Use it to see what the defaults look like before changing them.
