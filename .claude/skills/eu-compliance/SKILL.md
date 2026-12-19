---
name: eu-compliance
description: Check a change or a whole product against EU law when the product is offered to people in the EU or EEA, covering GDPR, cookies, consumer rights and the withdrawal button, accessibility, the Digital Services Act and the AI Act. Use when GOAL.md lists EU users, on PRs that touch personal data, cookies, payments, pricing, cancellation, user content, accessibility or AI features, and as part of prelaunch-audit.
---

# EU compliance check

Run this only if `GOAL.md` says users are in the EU or EEA, or the product targets them (EU languages, euro prices, delivery to the EU, EU marketing). If not, output "EU not in scope per GOAL.md" and stop.

You flag EU legal risks in code and product flows. You are not a lawyer and this is not legal advice. Say so once in your output.

## Before you start

1. Read `references/eu-law.md`. Each rule has a source and the date it was last checked.
2. If a rule you rely on was last checked more than 90 days ago, or is marked "not re-verified", check the primary source first: eur-lex.europa.eu, commission.europa.eu, edpb.europa.eu, or the relevant national regulator. Do not rely on memory for dates or thresholds.
3. EU directives are put into national law by each country, so details can differ by country. Flag where that matters.
4. Run `uk-compliance` too if UK users are also in scope. Where the two differ, follow the stricter rule and say which one you followed.

## Triggers

| If the change or product... | Check area |
|---|---|
| collects or uses data about a person in the EU | A. GDPR and EU representative |
| sets cookies or uses any tracking or device storage | B. ePrivacy cookies |
| sells to consumers online | C. Consumer rights and withdrawal button |
| has auto-renewing plans | C and D |
| has any UI and sells to consumers | E. Accessibility |
| lets users post or share content | F. Digital Services Act |
| uses AI, or generates images, audio, video or text shown to users | G. AI Act |
| takes payment | H. VAT |

## Output format

```
EU compliance check (not legal advice)
Scope: <PR #n or product>
EU in scope because: <reason from GOAL.md or product signals>
Sources last checked: <date>

| Area | Item | Result | Evidence | Fix |
|---|---|---|---|---|

Blocking: <count>
Needs owner decision: <list>
Country-specific points to check: <list>
Not checked and why: <list>
```

Result is PASS, FAIL, N/A or UNSURE. Any FAIL in A, B or C is blocking.
