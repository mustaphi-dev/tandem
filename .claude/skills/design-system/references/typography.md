# Typography

Status key: **Verified** = source read on the date shown. **Convention** = widely used practice, not a standard; follow it unless the project has a reason not to.

## Fonts

Pick one family for UI and body text. Add a mono only for code or data.

| Use | Default choice | Why | Licence |
|---|---|---|---|
| UI and body | System font stack | Zero download, native feel, fast | n/a |
| UI and body, branded | Inter | Designed for screens, has tabular numbers and slashed zero | SIL OFL 1.1 (verified 2026-12-19) |
| UI and body, branded | Geist Sans | Clean, made for interfaces | SIL OFL 1.1 (verified 2026-12-19) |
| Code and data | Geist Mono, or the system mono stack | Matches Geist; system mono costs nothing | SIL OFL 1.1 (Geist, verified 2026-12-19) |

Rules:

- Self-host fonts (for example with Fontsource) instead of loading them from a third-party CDN. This avoids a request to another company on every page view, which matters for UK and EU privacy.
- Load only the weights you use. A variable font file is usually smallest when you need 3 or more weights.
- Use `font-display: swap` so text shows while the font loads.
- Never use a font without checking its licence allows web use.

System font stack:

```css
--font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
```

## Size scale

Base body size is 16px (1rem). Use `rem` so text scales with the user's browser setting. (Convention.)

| Token | Size | Line height | Use |
|---|---|---|---|
| `--text-xs` | 12px / 0.75rem | 1.4 | Captions, labels on charts. Never for body text. |
| `--text-sm` | 14px / 0.875rem | 1.45 | Secondary text, table cells, dense UI |
| `--text-base` | 16px / 1rem | 1.5 | Body text, inputs, buttons |
| `--text-lg` | 18px / 1.125rem | 1.5 | Lead paragraph, large buttons |
| `--text-xl` | 20px / 1.25rem | 1.35 | Small section headings (h3) |
| `--text-2xl` | 24px / 1.5rem | 1.3 | Section headings (h2) in apps |
| `--text-3xl` | 30px / 1.875rem | 1.25 | Page title (h1) in apps. **Largest size in app UI.** |
| `--text-4xl` | 36px / 2.25rem | 1.2 | Marketing section titles only |
| `--text-5xl` | clamp(2.25rem, 4vw + 1rem, 3.5rem) | 1.1 | Marketing hero only. Max 56px. |

This is close to a 1.2 ratio (minor third), rounded to whole pixels. (Convention.)

Why the cap: oversized headings are one of the most common signs of AI slop. In product screens the content is the hero, not the title.

## Weight

- Use 3 weights at most: 400 (regular), 500 (medium), 600 (semibold).
- Headings: 600. Body: 400. Buttons and labels: 500.
- Avoid 700 to 900 except in a logo or a single marketing hero line.
- Never use weights below 400 for body text. Thin text fails readability, worst of all in dark mode.

## Spacing within text

- Line length: 60 to 75 characters for body text. In CSS: `max-width: 65ch`. (Convention; long lines are hard to track.)
- Large headings (30px and up): letter spacing `-0.01em` to `-0.02em`. Body text: `0`. All-caps labels: `+0.04em` to `+0.08em`, and use them rarely.
- Paragraph spacing: about `0.75em` to `1em` between paragraphs. Do not indent and space at the same time.

## Numbers and data

- Use tabular figures where numbers line up in columns: `font-variant-numeric: tabular-nums;`.
- Right-align numbers in tables. Left-align text.

## Alignment

- Left-align body text and form labels in left-to-right languages. Centre only short items: a hero line, an empty-state message, a single button.
- Do not justify text on the web. It creates uneven gaps.

## Hierarchy without size

Before making text bigger, try in this order: weight, then colour (primary vs muted), then spacing. Size is the last tool, not the first.
