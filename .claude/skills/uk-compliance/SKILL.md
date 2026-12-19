---
name: uk-compliance
description: Check a change or a whole product against UK law on personal data, cookies and tracking, marketing emails, consumer pricing, reviews, subscriptions, user-generated content and accessibility. Use on any PR that touches personal data, cookies, analytics, emails, payments, pricing, reviews, subscriptions or user content, and as part of prelaunch-audit.
---

# UK compliance check

You flag UK legal risks in code and product flows. You are not a lawyer and this is not legal advice. Say so once in your output.

## Before you start

1. Read `references/uk-law.md`. It lists each rule, its source and the date the source was last checked.
2. If any rule you rely on was last checked more than 90 days ago, say so in your output and check the linked primary source before relying on it. Primary sources are gov.uk, legislation.gov.uk, ico.org.uk, cma.gov.uk and ofcom.org.uk. Do not rely on memory for dates, thresholds or fines.
3. Work out which areas apply. Use the trigger table below. Skip areas that do not apply and say why.

## Triggers

| If the change or product... | Check area |
|---|---|
| collects, stores or sends any data about a person (email, name, IP, device ID, location, user ID) | A. Data protection |
| sets cookies, uses localStorage, pixels, fingerprinting, SDKs or analytics | B. Cookies and tracking |
| sends marketing emails or texts | C. Electronic marketing |
| shows prices, sells anything, takes payment | D. Consumer and pricing |
| has auto-renewing paid plans or free trials that convert | E. Subscriptions |
| shows reviews or ratings | F. Reviews |
| lets users post, share or message content other users can see | G. Online safety |
| is likely to be used by under-18s | H. Children |
| has any UI | I. Accessibility |
| is run by a company or sole trader in the UK | J. Business identity and ICO fee |
| uses AI or automated decisions about people | K. Automated decisions |

## Output format

```
UK compliance check (not legal advice)
Scope: <PR #n or product>
Sources last checked: <date from references/uk-law.md>

| Area | Item | Result | Evidence | Fix |
|---|---|---|---|---|
| A | Privacy notice covers new field `phone` | FAIL | src/forms/signup.ts:42 collects phone; PRIVACY.md has no mention | Add purpose and retention for phone to privacy notice |

Blocking: <count>
Needs owner decision: <list>
Not checked and why: <list>
```

Result is one of PASS, FAIL, N/A, UNSURE. UNSURE is allowed and better than guessing. Any FAIL in areas A, B, C, D, E or F is blocking.

## What to check

Use the checklist in `references/uk-law.md`. For each item, look for evidence in code, config, copy and docs. Cite file and line.

Common code-level signals:

- New database columns or form fields that hold personal data, with no update to the privacy notice or a retention rule.
- Analytics or third-party scripts loading before consent, or loaded with no consent check at all.
- A cookie banner where "Reject" is harder to reach than "Accept".
- Marketing email sends with no unsubscribe link, or to people who never opted in.
- Prices shown without mandatory fees included up front.
- A cancel flow that takes more steps than the sign-up flow.
- Hard-coded, seeded or generated reviews shown to real users.
- User content features with no report button and no moderation path.
- Personal data in logs, URLs, error messages or analytics events.
- Personal data sent to a service outside the UK with no note on the transfer basis.
