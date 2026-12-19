# UK law reference for agents

Not legal advice. Every item has a source and a "checked" date. **Verified** means the source was read on that date. **Not re-verified** means it comes from general knowledge and must be checked against the primary source before you rely on it.

Last full review: 2026-12-19.

## A. Data protection (UK GDPR, Data Protection Act 2018, as amended by the Data (Use and Access) Act 2025)

| Item | Status | Source |
|---|---|---|
| The Data (Use and Access) Act 2025 (DUAA) amends UK GDPR, DPA 2018 and PECR. It does not replace them. Main changes in force from 5 February 2026. ICO says all its data protection provisions were in force by 19 June 2026. | Verified 2026-12-19 | ico.org.uk/about-the-ico/what-we-do/legislation-we-cover/data-use-and-access-act-2025/ |
| Every controller must have a way for people to make data protection complaints, must acknowledge them, and must respond without undue delay. In force 19 June 2026. No exemptions. | Verified 2026-12-19 | ico.org.uk/for-organisations/how-to-deal-with-data-protection-complaints |
| Lawful basis recorded for each purpose. Privacy notice says what is collected, why, who receives it, how long it is kept, and people's rights. | Not re-verified | ico.org.uk UK GDPR guidance |
| Collect only what is needed (data minimisation). Set a retention period and delete after it. | Not re-verified | UK GDPR Art 5 |
| People can access, correct, delete and export their data. Build a way to do this. | Not re-verified | UK GDPR Arts 15 to 20 |
| Appropriate security: encryption in transit, access control, least privilege, no personal data in logs. | Not re-verified | UK GDPR Art 32 |
| Personal data breach: notify the ICO within 72 hours where required. Keep a breach log. | Not re-verified | UK GDPR Art 33 |
| Data sent outside the UK needs a transfer basis (adequacy regulations, IDTA or addendum). Check each vendor. | Not re-verified | ico.org.uk international transfers |
| Processors (hosting, email, analytics) need a contract with data protection terms. Most vendors offer a DPA. | Not re-verified | UK GDPR Art 28 |

## B. Cookies and tracking (PECR regulation 6, as amended by DUAA)

| Item | Status | Source |
|---|---|---|
| Rules cover cookies and similar "storage and access technologies": pixels, local storage, fingerprinting, scripts and tags. | Verified 2026-12-19 | ICO final storage and access technologies guidance, 29 April 2026 |
| Consent is needed unless an exception applies. DUAA added exceptions, including a narrow statistical (analytics) exception and a website appearance exception. Strictly necessary and security or fraud prevention uses are also exempt. | Verified 2026-12-19 | ICO SAT guidance; gov.uk DUAA PECR factsheet |
| An exception only applies if the technology is used **only** for that purpose. If one purpose needs consent, the whole use needs consent. | Verified 2026-12-19 | ICO SAT guidance (as summarised by Osborne Clarke, May 2026) |
| The analytics exception does not cover all analytics. Third-party analytics that also profile or advertise still need consent. | Verified 2026-12-19 | ICO SAT guidance |
| PECR fines now match UK GDPR levels. | Verified 2026-12-19 | Mayer Brown summary of DUAA PECR changes, July 2025 |
| Non-exempt scripts must not load before consent. Refusing must be as easy as accepting. Consent must be withdrawable. | Not re-verified | ICO SAT guidance |

Agent rule: default to no non-essential tracking. If a feature needs it, ADR plus consent gate.

## C. Electronic marketing (PECR regulations 22 and 23)

| Item | Status | Source |
|---|---|---|
| Marketing emails and texts to individuals need prior consent, unless the soft opt-in applies (existing customer, similar products, chance to opt out at collection and in every message). | Not re-verified | ico.org.uk PECR guidance |
| Every marketing message includes a working unsubscribe, and identifies the sender. | Not re-verified | PECR reg 23 |
| Transactional emails (receipts, password resets) are not marketing. Do not put promotions in them. | Not re-verified | ICO guidance |

## D. Consumer and pricing (DMCCA 2024, Consumer Contracts Regulations 2013, Consumer Rights Act 2015)

| Item | Status | Source |
|---|---|---|
| DMCCA consumer rules in force from 6 April 2025, including the ban on fake reviews and new drip pricing rules. | Verified 2026-12-19 | Deloitte and CMS summaries of DMCCA commencement |
| Drip pricing: the headline price must include unavoidable fees. | Verified 2026-12-19 | Cooley DMCCA summary |
| The CMA can enforce directly and fine up to 10% of global turnover. | Verified 2026-12-19 | DWF, Oct 2026; Charles Russell Speechlys |
| Before purchase: clear trader identity, total price, main features, cancellation rights. 14-day cancellation for most online sales. For digital content, the user must agree to immediate supply and acknowledge losing the right to cancel. | Not re-verified | Consumer Contracts Regulations 2013 |
| No dark patterns: no pre-ticked boxes for paid extras, no fake urgency or fake scarcity. | Not re-verified | DMCCA unfair commercial practices; CMA guidance |

## E. Subscriptions (DMCCA Part 4 Chapter 2)

| Item | Status | Source |
|---|---|---|
| New subscription contract rules due to start in **January 2027**, brought forward from spring 2027. Secondary legislation and final guidance were still awaited in October 2026. Check the exact date and final rules before launch. | Verified 2026-12-19 | Lewis Silkin Aug 2026; Latham & Watkins Sept 2026; DWF Oct 2026 |
| Expected duties: clear pre-contract information, reminder notices before free trials convert and before long renewals, a cooling-off period, and easy cancellation. Applies to most B2C paid recurring contracts, including those that start with a free trial. | Verified 2026-12-19 (expected scope, not final rules) | Latham & Watkins; DWF |

Agent rule: build cancellation to be as easy as sign-up, and build renewal reminders, now.

## F. Reviews

| Item | Status | Source |
|---|---|---|
| Fake reviews and concealed incentivised reviews are banned in all circumstances since 6 April 2025. Businesses that publish reviews must take reasonable steps to prevent fake ones. | Verified 2026-12-19 (ban and date) | Deloitte, CMS, Osborne Clarke DMCCA summaries |

Agent rule: never generate, seed or hard-code reviews or testimonials shown to real users.

## G. Online safety (Online Safety Act 2023)

| Item | Status | Source |
|---|---|---|
| If users can share content with other users (a user-to-user service) or you run a search service, you must complete an illegal content risk assessment, put safety measures in place, and keep records. | Verified 2026-12-19 | ofcom.org.uk illegal content duties |
| If children are likely to access the service, there are also children's risk assessment and protection duties. | Verified 2026-12-19 | ofcom.org.uk protection of children duties |

Agent rule: any feature that lets users post, comment, message or upload triggers an ADR and an Ofcom risk assessment task for the owner.

## H. Children

| Item | Status | Source |
|---|---|---|
| If the service is likely to be accessed by children, follow the ICO Age Appropriate Design Code: high privacy by default, no nudging, minimal data, geolocation off by default. | Not re-verified | ico.org.uk children's code |

## I. Accessibility

| Item | Status | Source |
|---|---|---|
| The Equality Act 2010 requires reasonable adjustments for disabled people, which applies to online services. Target WCAG 2.2 AA. (The stricter public sector accessibility regulations apply only to public bodies.) | Not re-verified | gov.uk accessibility guidance |

## J. Business identity and ICO fee

| Item | Status | Source |
|---|---|---|
| Organisations and sole traders that process personal information must pay the ICO data protection fee unless exempt. Use the ICO self-assessment. | Verified 2026-12-19 | ico.org.uk/for-organisations/data-protection-fee/ |
| Website shows business name, contact details and, for a company, registered number and office. | Not re-verified | Electronic Commerce Regulations 2002; Companies Act trading disclosure rules |
| VAT: register once taxable turnover passes the threshold. Selling digital services to consumers abroad has separate rules. Use a tax tool or merchant of record. | Not re-verified (threshold not checked) | gov.uk VAT registration |

## K. Automated decisions and AI

| Item | Status | Source |
|---|---|---|
| DUAA changed the rules on automated decision-making. Decisions with legal or similarly significant effects on people still need safeguards: tell people, let them contest, offer human review. | Partly verified 2026-12-19 (that it changed); safeguards not re-verified | Taylor Wessing DUAA summary; ICO guidance |

## Security baseline (not law, but expected)

- NCSC Cyber Essentials controls as a baseline: firewalls, secure configuration, access control, malware protection, patching. Not re-verified.

## How to update this file

Only the `improver` role or the owner edits this file, in a `harness-change` PR. Every change needs a primary source link and a new "checked" date.
