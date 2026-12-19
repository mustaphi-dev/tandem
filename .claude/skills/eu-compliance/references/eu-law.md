# EU law reference for agents

Not legal advice. **Verified** means the source was read on that date. **Not re-verified** means general knowledge that must be checked before relying on it.

Last full review: 2026-12-19.

## A. GDPR and EU representative

| Item | Status | Source |
|---|---|---|
| GDPR applies to a business outside the EU if it offers goods or services to people in the EU, even for free, or monitors their behaviour (Art 3(2)). Signals of targeting include EU languages, euro prices or delivery to the EU. | Verified 2026-12-19 | Taylor Wessing GDPR representative note; IAPP |
| A business with no EU establishment that is caught by Art 3(2) must appoint a representative in an EU member state where its users are, and name them in the privacy notice (Art 27). There is a narrow exemption for occasional, low-risk processing. | Verified 2026-12-19 | IAPP Art 27 Q&A; Art 27(3) text |
| Regulators do fine non-EU firms for not appointing one. The Dutch regulator fined LocateFamily.com EUR 525,000. | Verified 2026-12-19 (secondary source) | GDPR Local, citing Dutch DPA |
| Same core duties as UK GDPR: lawful basis, privacy notice, rights requests, security, breach notice within 72 hours, processor contracts, transfer basis for data leaving the EEA. | Not re-verified | GDPR Arts 5 to 46 |
| The UK is a separate regime. A UK business with EU users needs both UK and EU compliance. | Not re-verified | |

## B. ePrivacy cookies

| Item | Status | Source |
|---|---|---|
| Storing or reading information on a user's device needs prior consent unless strictly necessary (ePrivacy Directive Art 5(3), as applied by each country). | Not re-verified | ePrivacy Directive 2002/58/EC |
| The EU has no equivalent of the UK's DUAA analytics exemption, though some national regulators allow narrow audience measurement without consent. Default to consent for all analytics. | Not re-verified | National regulator guidance (for example CNIL) |
| Reject must be as easy as accept. No pre-ticked boxes. No tracking before consent. | Not re-verified | EDPB guidance; CJEU Planet49 |

Agent rule: with EU users, gate all non-essential scripts behind consent, including analytics.

## C. Consumer rights and the withdrawal button

| Item | Status | Source |
|---|---|---|
| Since 19 June 2026, traders selling to EU consumers online must provide an online withdrawal function ("withdrawal button") for distance contracts that carry a right of withdrawal. It applies to websites, customer portals and apps. | Verified 2026-12-19 | Chambers, Sept 2026; Hogan Lovells; Mondaq, June 2026 (Directive 2023/2673, new Art 11a CRD) |
| It applies whatever country the trader is based in, if it targets EU consumers. | Verified 2026-12-19 | JD Supra summary of Directive 2023/2673 |
| Withdrawal must be at least as easy as signing up. The consumer gets confirmation of the withdrawal on a durable medium. | Verified 2026-12-19 | CGI Ireland; BCLP |
| No phase-in period. Each country implemented it in its own law, so details can vary. | Verified 2026-12-19 | iubenda; BCLP |
| 14-day right of withdrawal for most online sales. For digital content and services, the consumer must give express consent to start early and acknowledge losing the right. | Not re-verified | Consumer Rights Directive 2011/83/EU |
| Price reductions must show the lowest price from the previous 30 days. | Not re-verified | Omnibus Directive 2019/2161 |
| Fake reviews banned. If you show reviews, say how you check they come from real customers. | Not re-verified | Unfair Commercial Practices Directive, as amended |

## D. Subscriptions

No single EU subscription law. Covered by C above plus national auto-renewal rules in some countries (for example Germany limits auto-renewal terms). Not re-verified. Build easy cancellation and renewal reminders as the default.

## E. Accessibility (European Accessibility Act)

| Item | Status | Source |
|---|---|---|
| Applies from 28 June 2025 to in-scope digital products and services sold in the EU, including e-commerce, and to businesses outside the EU. | Verified 2026-12-19 | iubenda; CookieYes; BCLP |
| Microenterprises providing services (under 10 staff and turnover or balance sheet of EUR 2 million or less) are exempt. Lawyers advise not to rely on it if you plan to grow. | Verified 2026-12-19 | Greenberg Traurig; CCPC Ireland; Taylor Wessing |
| Businesses relying on certain EAA exemptions must notify national authorities and keep their assessment. | Verified 2026-12-19 | Taylor Wessing |

Agent rule: build to WCAG 2.2 AA from the start.

## F. Digital Services Act

| Item | Status | Source |
|---|---|---|
| Any hosting service, which includes any app that stores user content, must have a notice-and-action mechanism for reporting illegal content. | Verified 2026-12-19 | Taylor Wessing DSA overview; Cooley |
| Small and micro enterprises (under 50 staff and under EUR 10 million turnover) are exempt from the heavier online platform duties such as internal complaint handling and transparency reports, but not from notice-and-action. | Verified 2026-12-19 | Taylor Wessing; K&L Gates; Traficom |
| A non-EU provider offering services in the EU must appoint a legal representative in the EU. | Verified 2026-12-19 (regulator slide deck) | CRC Mongolia DSA presentation; check Art 13 DSA |

## G. AI Act

| Item | Status | Source |
|---|---|---|
| The AI Omnibus (Regulation 2026/1744 of 8 July 2026) moved high-risk obligations to 2 December 2027 (Annex III systems) and 2 August 2028 (AI in regulated products, Annex I). | Verified 2026-12-19 | FPF AI Act timeline, July 2026; Gibson Dunn |
| Marking or watermarking duties for AI-generated content were proposed to move to 2 December 2026. Confirm in the final text. | Partly verified 2026-12-19 (proposal stage) | Proskauer, May 2026 |
| Transparency: tell users when they are interacting with an AI system, and label AI-generated or manipulated content. | Not re-verified | AI Act Art 50 |
| Prohibited practices (for example manipulative techniques, social scoring) have applied since February 2025. The Omnibus added a new prohibited practice. | Partly verified 2026-12-19 | FPF; Cooley |

Agent rule: any AI feature gets an ADR that says which AI Act category it falls in and why.

## H. VAT

| Item | Status | Source |
|---|---|---|
| Digital services sold to EU consumers are taxed where the consumer is. Non-EU sellers usually register for the EU One Stop Shop (non-Union scheme). Use a tax tool or merchant of record. | Not re-verified | European Commission VAT e-commerce guidance |

## How to update this file

Only the `improver` role or the owner edits this file, in a `harness-change` PR. Every change needs a primary source link and a new date.
