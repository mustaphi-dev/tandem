---
name: spec-and-flows
description: Turn an approved idea into a short spec with user flows, screens, states, edge cases and acceptance criteria before any code is written. Use after should-we-build-this says build, when the planner creates issues for a feature, and when a builder finds an issue has no clear "done when".
---

# Spec and flows

Write the spec in `docs/specs/NNNN-short-name.md`. Keep it to one or two pages. The planner turns it into issues.

## 1. Problem and scope

- **Problem:** one or two sentences, from `should-we-build-this`.
- **Who:** the specific user.
- **Done when:** checkable outcomes. "A new user can create an invoice and send it as a PDF in under 2 minutes" beats "Invoicing works".
- **Out of scope:** what this version deliberately does not do.

## 2. User flows

For any flow with UI, read the `ui-research` brief first (or run it). Base the flow on what users already expect from similar products, and on the pain points found in reviews.

For each main task, write the steps as a numbered list, then draw it as a simple flow (Mermaid in the spec is fine).

```
1. User clicks "New invoice"
2. Fills client, items, due date
3. Clicks "Preview"
4. Clicks "Send"   -> success: invoice marked sent, email delivered
                   -> failure: error shown, invoice stays draft
```

Rules:

- Start from where the user actually is (an email link, the dashboard, a search result), not from a blank screen.
- Count the steps. Remove any step that does not add value.
- Every branch ends somewhere clear: success, error with a way out, or cancel.

## 3. Screens and states

For each screen in the flow, list:

| Screen | Empty | Loading | Error | Success | Permissions |
|---|---|---|---|---|---|

Use the patterns in `design-system/references/ux-patterns.md`. A screen without all its states is not specified.

## 4. Edge cases

Think through at least these:

- Double submit, slow network, lost response (see `senior-review`).
- Very long text, empty fields, special characters, other languages and right-to-left text if relevant.
- No data, one item, thousands of items.
- User without permission. Session expired mid-flow.
- Two users editing the same thing.
- Time zones and dates near midnight. Money and rounding.
- Deleted or archived records that something still refers to.

## 5. Data and API

- Run `system-design` step 1 and 2: which problems are in play, which day-one patterns apply, which patterns are deferred and what signal would trigger them.

- New or changed data, with types and who can read and write it.
- Personal data: what, why, how long it is kept (feeds the compliance skills).
- API endpoints needed. Follow `api-and-data`.

## 6. Acceptance criteria

Written as tests where possible:

```
Given a draft invoice with no items
When the user clicks "Send"
Then the form shows "Add at least one item" next to the items list
And the invoice stays a draft
```

Each criterion becomes a test in `testing-strategy`.

## 7. Risks and decisions

- Risk flags from the planner list (auth, personal data, payments and so on).
- Decisions that need an ADR.
- Open questions for the owner. Do not guess the answers.
