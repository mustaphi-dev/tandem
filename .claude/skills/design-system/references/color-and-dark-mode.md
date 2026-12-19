# Colour and dark mode

## The rules that are requirements (WCAG 2.2 AA)

| Rule | Minimum | Status |
|---|---|---|
| Normal text against its background | 4.5:1 | Verified 2026-12-19 (WCAG 2.2 SC 1.4.3) |
| Large text (24px+ regular, or about 18.7px+ bold) | 3:1 | Verified 2026-12-19 (WCAG 2.2 SC 1.4.3); size thresholds are WCAG's definition, not re-verified |
| UI component boundaries and icons needed to understand the UI (input borders, focus rings, checkbox outlines) | 3:1 against adjacent colours | Verified 2026-12-19 (WCAG 2.2 SC 1.4.11) |
| Focus indicator | Visible, and for AAA at least 3:1 between focused and unfocused states | Verified 2026-12-19 (WCAG 2.2 What's new) |
| Colour alone must not carry meaning | Add text, icon or pattern | Not re-verified (WCAG SC 1.4.1) |

Disabled controls and pure decoration (dividers between cards, background patterns) are exempt from contrast rules. Do not abuse this: if a user needs to see it to use the page, it needs contrast.

## Build colours as roles, not hex values

Components use role tokens only. Never put a hex value in a component.

| Role | Meaning |
|---|---|
| `--bg` | Page background |
| `--surface` | Cards, panels, sidebar |
| `--surface-raised` | Menus, popovers, dialogs (one step above surface) |
| `--text` | Primary text |
| `--text-muted` | Secondary text. Must still pass 4.5:1 on `--bg` and `--surface`. |
| `--border` | Decorative dividers (exempt from contrast) |
| `--border-strong` | Input and control borders (needs 3:1) |
| `--accent` | Primary buttons, links, selected state. One accent only. |
| `--on-accent` | Text and icons on top of `--accent` |
| `--danger`, `--success`, `--warning` | Status. Always paired with an icon or text, never colour alone. |
| `--focus` | Focus ring |

`references/tokens.css` has a tested starting palette.

## Dark mode

Dark mode is a second palette for the same roles, not an inverted light mode.

| Rule | Status | Source |
|---|---|---|
| Use dark grey, not pure black, for large surfaces. Material's baseline dark surface is #121212. Dark grey shows depth and shadows better and reduces eye strain. | Verified 2026-12-19 | Material Design 2 dark theme guidance |
| Avoid pure white text on dark backgrounds. Bright #FFFFFF text appears to "vibrate" or bleed. Material uses white at 87% opacity for high-emphasis text and 60% for medium. | Verified 2026-12-19 | Google Material dark theme codelab |
| Show elevation with lighter surfaces, not stronger shadows. Higher layers get a lighter grey. | Verified 2026-12-19 | Material Design 2 dark theme |
| Desaturate saturated brand colours in dark mode. Saturated colours vibrate on dark surfaces and can fail contrast. Use a lighter, less saturated tint of the accent. | Verified 2026-12-19 | Material Design dark theme; Google Design library |
| Do not fill large areas with bright colour in dark mode. Keep colour for small accents. | Verified 2026-12-19 | Material Components dark theme docs |

Implementation:

```css
:root { color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { /* dark tokens */ } }
:root[data-theme="dark"] { /* same dark tokens, for a manual toggle */ }
```

- Respect the system setting by default. Offer a toggle (light, dark, system) and remember the choice.
- Set the theme before first paint (a tiny inline script that reads the saved choice) to avoid a white flash.
- Images: lower brightness slightly in dark mode if they glare (`filter: brightness(.9)`), or provide dark variants of illustrations and logos.
- Test every screen in both modes. Dark mode bugs hide in rarely used states: errors, empty states, disabled inputs, charts.

## Blending text with coloured backgrounds

- Text on a coloured surface uses that surface's `--on-*` token. Do not reuse `--text`.
- Do not put muted grey text on a coloured background. Use the `--on-*` colour with reduced opacity only if the result still passes 4.5:1.
- Tinted surfaces (a light accent background for a selected row or a badge): use a very light tint of the accent in light mode (around 8 to 12% mix with the background) and a dark tint in dark mode (around 15 to 20% mix with the surface). Text on it stays `--text` or a darker shade of the accent. Check contrast. (Convention.)
- Text over images or video: add a solid or gradient scrim behind the text and check contrast at the worst point of the image.
- Charts: do not rely on hue alone. Vary lightness, add labels or patterns, and check every series against the background in both modes.

## Checking contrast

Run this on the final token values and paste the output in the PR:

```
python3 .claude/skills/design-system/references/check_contrast.py path/to/tokens.css
```

It reads `--name: #hex` pairs and checks the required pairs for both modes. If your tokens use another format, convert to hex first or check pairs with a contrast tool.
