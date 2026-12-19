# Established libraries by job

Status key: **Verified** = checked against the project's own site or repo on the date shown. **Not re-verified** = widely used as far as we know, but check the current version, maintenance and licence before adding.

The owner builds Vue SPAs, so Vue options come first where both exist.

## UI components

| Stack | Option | Type | Status |
|---|---|---|---|
| Vue | Reka UI (formerly Radix Vue) | Headless, accessible primitives (WAI-ARIA patterns), MIT | Verified 2026-12-19 |
| Vue | shadcn-vue | Styled components copied into your repo, built on Reka UI | Not re-verified |
| Vue / Nuxt | Nuxt UI | Styled components on Reka UI, includes chat components | Verified 2026-12-19 (chat components) |
| Vue | PrimeVue, Vuetify | Full styled kits. Faster to start, harder to make look distinct. | Not re-verified |
| React | Radix UI primitives, React Aria (Adobe) | Headless, accessible | Not re-verified |
| React | shadcn/ui | Styled components copied into your repo, built on Radix | Not re-verified |
| Any | Headless UI | Headless components for Vue and React | Not re-verified |

Rule: prefer headless or copy-in components so the product does not look like every other site using the same kit, and so the design tokens control the look.

## Styling

| Option | Notes | Status |
|---|---|---|
| Plain CSS with custom properties | Works everywhere. Use with `design-system` tokens. | n/a |
| Tailwind CSS | Map the theme to the design tokens. Do not use raw palette colours in components. | Not re-verified (version) |

## Icons and fonts

See `design-system/references/icons.md` and `typography.md`. Lucide, Tabler, Phosphor, Inter and Geist licences verified 2026-12-19.

## Animation

| Stack | Option | Status |
|---|---|---|
| Vue | Motion for Vue (`motion-v`), MIT | Verified 2026-12-19 |
| React | Motion (`motion/react`, formerly Framer Motion) | Verified 2026-12-19 |
| Any | CSS transitions and the View Transitions API first | n/a |

## State, data fetching and forms

| Job | Vue | React | Status |
|---|---|---|---|
| App state | Pinia | Zustand, or React context for small apps | Not re-verified |
| Server data and caching | TanStack Query (Vue Query) | TanStack Query | Not re-verified |
| Forms | VeeValidate | React Hook Form | Not re-verified |
| Schema validation (shared client and server) | Zod or Valibot | Zod or Valibot | Not re-verified |
| Utilities | VueUse | n/a | Not re-verified |

## Dates, money, IDs

| Job | Option | Notes |
|---|---|---|
| Dates | `Intl.DateTimeFormat` first; date-fns or Day.js if you need maths | Store and send times in UTC (ISO 8601). Format in the user's time zone only at display. |
| Time zones going forward | The `Temporal` API where supported | Check browser support before relying on it. Not re-verified. |
| Money | Store as integer minor units (pence, cents) with a currency code. Format with `Intl.NumberFormat`. | Never use floats for money. |
| IDs | `crypto.randomUUID()` | Built in. No dependency. |

## Back end and data (common, solid choices)

| Job | Options | Status |
|---|---|---|
| Database | PostgreSQL | Not re-verified (version) |
| Postgres practices | Supabase `supabase-postgres-best-practices` vendor skill | Pinned in `skills.lock.json` |
| ORM / query builder (TypeScript) | Drizzle, Prisma, Kysely | Not re-verified |
| ORM (Python) | SQLAlchemy, Django ORM | Not re-verified |
| Python API | FastAPI, Django | Not re-verified |
| Node API | Hono, Fastify, Express (mature but older) | Not re-verified |
| Auth | Use a proven provider or library. Never write your own password hashing or session crypto. | Policy |
| Payments | Stripe (see `stripe-best-practices` vendor skill) | Pinned in `skills.lock.json` |

## Testing and quality

| Job | Option | Status |
|---|---|---|
| Unit and component tests | Vitest, plus Vue Test Utils or Testing Library | Not re-verified |
| End-to-end and visual checks | Playwright | Not re-verified |
| Accessibility checks | axe-core (via Playwright or Vitest) | Not re-verified |
| Lint and format | ESLint, Prettier (or Biome) | Not re-verified |
| Python | pytest, Ruff | Not re-verified |

## AI features

| Job | Option | Status |
|---|---|---|
| Model calls, streaming, tools | Vercel AI SDK | Verified 2026-12-19 (as the base for AI Elements and Nuxt UI chat) |
| Chat UI, React | AI Elements | Verified 2026-12-19 |
| Chat UI, Vue | Nuxt UI chat components | Verified 2026-12-19 |

## Observability

| Job | Option | Status |
|---|---|---|
| Error tracking | Sentry (or the host's built-in tools) | Not re-verified |
| Traces and metrics | OpenTelemetry, sending to any compatible backend | Not re-verified |
