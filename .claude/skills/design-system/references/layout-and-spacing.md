# Layout, spacing and target sizes

## Spacing scale

Use a 4px base. Every margin, padding and gap comes from this list. (Convention.)

| Token | Value |
|---|---|
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-5` | 20px |
| `--space-6` | 24px |
| `--space-8` | 32px |
| `--space-10` | 40px |
| `--space-12` | 48px |
| `--space-16` | 64px |
| `--space-24` | 96px |

Rules:

- Related items sit closer together than unrelated ones. Spacing inside a group must be smaller than spacing between groups.
- Inside components: 8 to 16px. Between sections in an app: 24 to 48px. Between marketing sections: 64 to 96px.
- Prefer `gap` on flex and grid over margins on children.

## Target sizes

| Rule | Size | Status |
|---|---|---|
| WCAG 2.2 AA minimum for pointer targets | 24 x 24 CSS px, or enough spacing that a 24px circle around each target does not overlap another. Exceptions include inline links in text. | Verified 2026-12-19 (W3C, SC 2.5.8) |
| WCAG AAA enhanced target size | 44 x 44 CSS px | Verified 2026-12-19 (W3C, SC 2.5.5) |
| Apple HIG minimum hit target | 44 x 44 pt | Verified 2026-12-19 (Apple design tips) |
| Material minimum touch target | 48 x 48 dp | Verified 2026-12-19 (Shopify dev docs, Android accessibility help) |

Harness rule: 24px is the legal floor, not the goal. Use 40px minimum height for buttons and inputs on desktop, and 44px or more on touch screens. Icon buttons can look small but must have a 40 to 44px hit area (use padding).

## Component sizes (convention)

| Component | Height | Horizontal padding |
|---|---|---|
| Button, small | 32px (desktop only, dense tables) | 12px |
| Button, default | 40px | 16px |
| Button, large / touch | 44 to 48px | 20px |
| Input | Same as the button next to it | 12px |

## Radius

Pick one radius scale and keep it: `--radius-sm` 4px (inputs, badges), `--radius-md` 8px (buttons, cards), `--radius-lg` 12px (dialogs, large panels), `--radius-full` for pills and avatars. Nested elements use a smaller radius than their parent. (Convention.)

## Layout

- Content width: reading columns 640 to 768px. App content areas up to about 1200 to 1440px. Do not stretch text across a wide screen.
- Breakpoints: design mobile first. Check at 375px (phone), 768px (tablet), 1280px (laptop). Nothing should scroll sideways at 320px.
- App shell: a sidebar for 5 or more top-level areas; top navigation for fewer. On mobile, collapse the sidebar into a drawer.
- Keep the main action in a predictable place: bottom-right of a dialog or form, top-right of a page header.

## Shadows and borders

- Light mode: subtle shadows for raised layers (menus, dialogs), borders for flat containers. Do not use both heavily on the same element.
- Dark mode: lighter surfaces show elevation. Shadows barely show on dark backgrounds.
- At most 3 elevation levels: flat, raised (cards, menus), overlay (dialogs).
