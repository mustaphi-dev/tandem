# Icons

## Pick one set

| Set | Style | Licence | Framework packages | Notes |
|---|---|---|---|---|
| Lucide | Outline, 24x24 grid, 2px stroke by default | ISC (verified 2026-12-19) | React, Vue, Svelte and more | Default choice for app UI. Forked from Feather; Feather-derived icons carry an MIT notice. |
| Tabler Icons | Outline plus filled, 24x24 grid, 2px stroke | MIT (verified 2026-12-19) | React, Vue, Svelte | Larger set. Good when Lucide lacks an icon. |
| Phosphor | Six weights: thin, light, regular, bold, fill, duotone | MIT (verified 2026-12-19) | React, Vue and more | Good when you need filled and outline versions of the same icon. |
| Heroicons | Outline and solid | MIT (secondary source, 2026-12-19) | React, Vue | Pairs with Tailwind. Smaller set. |

Rules:

- One set per product. Mixing sets is a clear slop signal: stroke widths, corner styles and proportions will not match.
- If an icon is missing, draw it on the same grid and stroke as the set, or pick a different metaphor. Do not borrow from another set.
- Keep the licence notice in the project (in `THIRD_PARTY_NOTICES.md` or similar).

## Sizes and stroke

| Context | Icon size | Stroke |
|---|---|---|
| Inline with 14px text, dense tables | 16px | 1.5 to 2px |
| Default UI, buttons, nav | 20px | 1.5 to 2px |
| Large buttons, empty states | 24px | 2px |
| Feature illustrations | 32 to 48px | keep the same stroke style |

- Use one stroke width across the product (for example 1.75 or 2). Lucide and Tabler let you set it globally.
- Icons use `currentColor` so they take the text colour and work in dark mode automatically.
- Align icons to the text baseline or centre them on the line box. Gap between icon and label: 6 to 8px.

## Meaning and accessibility

- Icons with a label next to them are decorative: `aria-hidden="true"`.
- Icon-only buttons need an accessible name (`aria-label`) and a tooltip on hover and focus.
- Use icon-only buttons only for well-known actions: close, search, menu, more, copy, settings. Everything else gets a text label.
- Use the same icon for the same action everywhere. Do not use one icon for two different actions.
- Filled versus outline can show state (selected tab filled, others outline). Do not mix them for any other reason.

## Patterns seen in large chat and editor apps (observed, not official specs)

These are visible in public apps such as Claude, ChatGPT and Grok. They are observations, not published design specs from those companies.

- Thin, consistent outline icons at about 16 to 20px in toolbars and message actions.
- Message actions (copy, retry, edit, feedback) appear on hover or focus, in a single row, muted until hovered.
- The send button is the only strongly coloured control in the composer. It changes to a stop button while a response is streaming.
- Sidebars use icon plus label. Collapsed sidebars show icons only, with tooltips.
