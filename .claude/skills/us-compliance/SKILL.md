---
name: us-compliance
description: Check a change or a whole product against US federal and state law when it is offered to people in the US, covering state privacy laws, children's privacy (COPPA), auto-renewal and cancellation, fake reviews, email marketing, accessibility and sales tax. Use when GOAL.md lists US users, on PRs that touch personal data, tracking, payments, subscriptions, reviews, emails or children, and as part of prelaunch-audit.
---

# US compliance check

Run this only if `GOAL.md` says users are in the US, or the product targets them. If not, output "US not in scope per GOAL.md" and stop.

You flag US legal risks in code and product flows. You are not a lawyer and this is not legal advice. Say so once in your output.

US law is a patchwork. There is no single federal privacy law. Most duties come from state laws with different thresholds, plus federal rules enforced by the FTC. Many state laws only apply once you pass a size threshold, so record the business's size in your output and say which laws you assumed apply.

## Before you start

1. Read `references/us-law.md`. Each rule has a source and a "checked" date.
2. If a rule was last checked more than 90 days ago, or is marked "not re-verified", check the primary source: ftc.gov, federalregister.gov, ecfr.gov, or the state attorney general or legislature site.
3. When unsure which state laws apply, design to the strictest common rule (California is usually the reference) and say so.

## Triggers

| If the change or product... | Check area |
|---|---|
| collects data about people in the US | A. State privacy laws |
| could be used by under-13s, or is aimed at children | B. COPPA |
| has auto-renewing plans or free trials | C. Auto-renewal and cancellation |
| shows reviews or testimonials | D. Reviews |
| sends marketing email or texts | E. Email and SMS |
| has any UI | F. Accessibility |
| takes payment | G. Sales tax |
| uses AI to make decisions about people | H. AI |

## Output format

```
US compliance check (not legal advice)
Scope: <PR #n or product>
US in scope because: <reason>
Business size assumptions: <revenue, number of US users, data sales>
Sources last checked: <date>

| Area | Item | Result | Evidence | Fix |
|---|---|---|---|---|

Blocking: <count>
Needs owner decision: <list>
State laws assumed to apply: <list and why>
Not checked and why: <list>
```

Result is PASS, FAIL, N/A or UNSURE. Any FAIL in B, C or D is blocking. A FAIL in A is blocking if the business meets any state threshold.
