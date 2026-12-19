# Motion

Motion should explain what changed. If it only decorates, remove it. For marketing sites, `web-design-toolkit` covers bigger motion ideas.

## Durations (convention)

| Change | Duration | Easing |
|---|---|---|
| Hover, press, colour change | 100 to 150ms | ease-out |
| Small UI: dropdown, tooltip, toggle | 150 to 200ms | ease-out to open, ease-in to close |
| Dialogs, drawers, page sections | 200 to 300ms | ease-out |
| Large page transitions | 300 to 500ms | custom, use sparingly |

- Exits are faster than entrances.
- Animate `transform` and `opacity`. Avoid animating `width`, `height`, `top` or `left`, which cause layout work and jank.
- Never block input while an animation plays.

## Reduced motion (requirement)

Respect the user's setting. Replace movement with a fade or no animation:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

Parallax, auto-playing video, and large scroll effects must stop entirely under reduced motion.

## Libraries

| Need | Library | Notes |
|---|---|---|
| Simple transitions | CSS only | First choice. No dependency. |
| Component animation in Vue | Motion for Vue (`motion-v`) | MIT. A port of Motion for React, released 2025 (verified 2026-12-19). |
| Component animation in React | Motion (`motion/react`, formerly Framer Motion) | Same project as above (verified 2026-12-19). |
| Timelines and complex sequences | Motion, or Anime.js | Check bundle size before adding. |

## Loading feedback (convention)

- Under about 300ms: show nothing. A flash of a spinner feels slower.
- 300ms to a few seconds: skeletons for content areas, a spinner inside the button that was pressed.
- Longer: a progress bar with real progress, or steps ("Uploading", "Processing").
- Streaming responses (AI): show text as it arrives. See `ai-interfaces.md`.
