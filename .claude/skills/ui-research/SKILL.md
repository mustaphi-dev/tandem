---
name: ui-research
description: Research how similar products and the best large products solve the same screen or flow, read what users complain about in reviews, and turn that into a short design brief before any UI is designed. Use before designing a new screen, flow or product, and when a design feels generic.
---

# UI research before design

Do not design from a blank page or from memory. Most screens (sign-up, settings, pricing, dashboards, checkout, search, chat) have been solved well by products people already use. Users expect yours to behave the same way. Find those solutions, learn from what users hate about them, then design.

## Step 1: Find the comparison set (5 to 8 products)

Pick from three groups:

1. **Direct competitors:** products solving the same problem for the same users.
2. **Category leaders:** the products with the best reputation for this kind of screen, even in other markets. For example: Linear, Notion, Stripe, Vercel, Figma for SaaS and dashboards; Apple, Airbnb, Monzo for consumer flows; Claude, ChatGPT for AI chat; GOV.UK for forms and plain language.
3. **One wildcard:** a product from a different field that does this specific interaction unusually well.

Write why each was picked.

## Step 2: Look at real screens and flows

Sources, in order of usefulness:

| Source | What it gives | Notes |
|---|---|---|
| The product itself (free tier, trial, public pages) | The real, current experience | Best evidence. Screenshot each step of the flow. |
| Mobbin | Searchable library of real screens and flows from shipped apps | Free account has limited access; full library is paid (verified 2026-12-19). Has an API for agents. |
| Refero | Screens and real brands' design systems | In the owner's `web-design-toolkit` catalogue. Check terms. |
| Page Flows, SaaSFrame, Land-book | Flow recordings, SaaS screens, landing pages | Not re-verified. |
| Public design systems | Material 3, Apple HIG, GOV.UK Design System, Shopify Polaris, IBM Carbon, Atlassian | Free, documented reasoning, not just pictures. |

For each product, record per screen: layout, what is the primary action, what information is shown first, how many steps the flow takes, how errors and empty states look, what text is on screen.

If you cannot access a source (paywall, sign-in needed), say so and use the next one. Never invent what a product looks like.

## Step 3: Read reviews for pain points

What users complain about is the best design input you can get.

| Where | Look for |
|---|---|
| Apple App Store and Google Play reviews (1 to 3 stars) | Confusing flows, missing features, things people cannot find |
| G2, Capterra, Trustpilot | Business users' complaints about setup, pricing, workflow |
| Reddit, Hacker News threads about the product | Honest frustrations and workarounds |
| Product's own community forum or feedback board | Most-requested features |

Collect at least 10 specific complaints across the set, each with a link. Group them into themes. A complaint that appears for several products is an opportunity.

## Step 4: Write the brief

Save as `docs/research/YYYY-MM-DD-<screen-or-flow>.md`:

```
## What we are designing
## Comparison set (and why each)
## Patterns everyone uses (users will expect these)
## Best execution seen (which product, what exactly, screenshot or link)
## Common complaints (theme, count, example links)
## What we will do
- Copy: standard patterns users expect (list)
- Improve: pain points we will solve (list)
- Avoid: things users hate (list)
## Open questions for the owner
```

## Rules

- Take patterns, structure, spacing ideas and interaction ideas. Never copy logos, brand colours, illustrations, icons, wording or code from another product. That is copying their identity and may infringe their rights.
- "Big company does it" is a reason to consider a pattern, not proof it fits. Check it against your users.
- Prefer patterns that appear in most of the comparison set. Unusual patterns need a reason.
- Screenshots used for research stay in `docs/research/` and are not shipped in the product.
- Hand the brief to `design-system` and `spec-and-flows`.
