# US law reference for agents

Not legal advice. **Verified** means the source was read on that date. **Not re-verified** means general knowledge that must be checked before relying on it.

Last full review: 2026-12-19.

## A. State privacy laws

| Item | Status | Source |
|---|---|---|
| There is no comprehensive federal consumer privacy law. Duties come from state laws. | Verified 2026-12-19 | SmartSuite state tracker; Clym |
| About 20 states have comprehensive privacy laws in effect in 2026. Indiana, Kentucky and Rhode Island started on 1 January 2026. Oklahoma and Alabama start in 2027. | Verified 2026-12-19 | Enzuzo, Aug 2026; MultiState; Baker Hostetler Q1 2026 |
| Laws usually apply only once a business passes thresholds based on revenue, number of residents' records, or share of revenue from selling data. | Verified 2026-12-19 | Osano |
| California's updated CCPA regulations took effect 1 January 2026, adding risk assessments, cybersecurity audits and rules on automated decision-making technology. | Verified 2026-12-19 | Baker Hostetler; O'Melveny, Apr 2026 |
| More states now require businesses to honour universal opt-out signals such as Global Privacy Control. Connecticut joined in January 2026. | Verified 2026-12-19 | Baker Donelson |
| Common duties where a law applies: privacy notice, rights to access, delete and correct, opt out of sale, sharing and targeted ads, "Do Not Sell or Share" link in California, honour GPC, extra consent for sensitive data. | Not re-verified (varies by state) | State statutes |
| Exact thresholds (for example California's revenue threshold, which is inflation-adjusted) were not checked in this review. | Not re-verified | cppa.ca.gov |

Agent rule: honour Global Privacy Control signals and offer an opt-out of ad tracking by default. It costs little and covers most states.

## B. Children's privacy (COPPA)

| Item | Status | Source |
|---|---|---|
| COPPA applies to services aimed at children under 13, or that have actual knowledge they collect data from under-13s. Verifiable parental consent is needed before collecting their personal information. | Verified 2026-12-19 | Finnegan, May 2026 |
| The amended COPPA Rule took effect 23 June 2025 and full compliance was required by 22 April 2026. | Verified 2026-12-19 | Federal Register, 22 April 2025 |
| The amended rule adds biometric identifiers to personal information, expands notice and consent duties, requires a written security programme, and limits retention to what is reasonably necessary. | Verified 2026-12-19 | Finnegan; Davis Polk, Apr 2026 |
| The FTC says it will actively enforce the amended rule. | Verified 2026-12-19 | Davis Polk |

Agent rule: if under-13s could plausibly use the product, flag it to the owner before building any feature that collects data.

## C. Auto-renewal and cancellation

| Item | Status | Source |
|---|---|---|
| The FTC's "Click-to-Cancel" rule was vacated by the Eighth Circuit on 8 July 2025, on procedural grounds. | Verified 2026-12-19 | Cooley, July 2025; Gibson Dunn |
| The FTC has restarted rulemaking and still enforces subscription practices under ROSCA and Section 5 of the FTC Act. | Verified 2026-12-19 | Gibson Dunn, Feb 2026; Jones Day, May 2026 |
| ROSCA requires clear disclosure of terms before billing, express informed consent, and a simple way to stop recurring charges. | Verified 2026-12-19 | Jones Day; Gibson Dunn |
| About 30 states have their own auto-renewal laws, some stricter than the vacated federal rule. California, for example, requires an annual reminder before renewal that discloses the price. | Verified 2026-12-19 | Jones Day, May 2026 |

Agent rule: same design as UK and EU. Clear terms before purchase, explicit consent, renewal and trial-end reminders, and online cancellation as easy as sign-up.

## D. Reviews and testimonials

| Item | Status | Source |
|---|---|---|
| The FTC Rule on the Use of Consumer Reviews and Testimonials took effect 21 October 2024. It bans fake reviews and testimonials, including AI-generated ones, buying reviews, undisclosed insider reviews, and review suppression. | Verified 2026-12-19 | Federal Register, 22 Aug 2024; FTC press release |
| The FTC can seek civil penalties for knowing violations, up to $51,744 per violation at the time the rule was issued. The figure is inflation-adjusted. | Verified 2026-12-19 (2024 figure) | WilmerHale; Crowell |

Agent rule: never generate, seed or hard-code reviews or testimonials.

## E. Email and SMS

| Item | Status | Source |
|---|---|---|
| CAN-SPAM: accurate sender and subject, a physical postal address, a working unsubscribe that is honoured within 10 business days. | Not re-verified | ftc.gov CAN-SPAM guide |
| Marketing texts need prior express written consent under the TCPA. | Not re-verified | FCC |

## F. Accessibility

| Item | Status | Source |
|---|---|---|
| Courts have applied the ADA to websites and apps of businesses open to the public, and lawsuits are common. There is no detailed federal rule for private businesses. Target WCAG 2.2 AA. | Not re-verified | ADA Title III case law; ada.gov |

## G. Sales tax

| Item | Status | Source |
|---|---|---|
| States can require out-of-state sellers to collect sales tax once they pass an economic nexus threshold. Whether digital goods and SaaS are taxed varies by state. Use a tax tool or merchant of record. | Not re-verified | South Dakota v. Wayfair (2018); state revenue sites |

## H. AI

| Item | Status | Source |
|---|---|---|
| Some states regulate automated decisions about people (for example California's ADMT rules under the CCPA, noted in A). Others have AI-specific laws with changing dates. | Partly verified 2026-12-19 (California only) | Baker Hostetler |

## How to update this file

Only the `improver` role or the owner edits this file, in a `harness-change` PR. Every change needs a primary source link and a new date.
