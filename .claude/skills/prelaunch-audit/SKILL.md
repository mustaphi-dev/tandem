---
name: prelaunch-audit
description: Audit a project before it goes live across production readiness, discoverability, UK legal and trust, payments, security and operations. Reports pass, fail or n/a per item. Use before any launch, before switching payments to live mode, and when GOAL.md stop criteria include launch.
---

# Pre-launch audit

The happy path is usually built. This audit checks everything around it: being found, being legal, getting paid safely, and surviving failure.

Audit the project against every item below. Report PASS, FAIL or N/A per item, with evidence. Fix what you can on a branch. Flag what needs a human decision. Do not launch until every FAIL is fixed or the owner has explicitly accepted it in writing in the launch issue.

Run these first and include their results:

1. The compliance skill for each region under "Users are in" in `GOAL.md`: `uk-compliance`, `eu-compliance`, `us-compliance`.
2. `unslop-checklist` on the whole product.
3. Any approved security audit skill in `skills.lock.json` (for example Cloudflare `security-audit`).

## 1. Production and discoverability

- [ ] Custom domain connected. HTTPS only, HSTS on.
- [ ] Framework branding removed from title, favicon, 404 page.
- [ ] Unique page title, meta description and one H1 per page.
- [ ] Canonical tags. Structured data where it helps (for example local business).
- [ ] `robots.txt` does not block crawlers by accident. `sitemap.xml` exists and is submitted.
- [ ] Custom 404 and 500 pages. Favicon. Social share images.
- [ ] Alt text on images. No console errors on key pages.
- [ ] Production source maps not public. JS bundle size checked.
- [ ] PageSpeed Insights run on key pages. Results recorded.
- [ ] Search Console and Bing Webmaster Tools set up (owner task).

## 2. Legal and trust

Use the regional compliance skills for detail. At minimum, for the UK:

- [ ] Privacy notice, terms, cookie notice and (if selling) refund and cancellation policy published and linked in the footer.
- [ ] Business identity and contact details shown.
- [ ] Cookie consent works: non-essential scripts do not load before consent, reject is as easy as accept.
- [ ] Data protection complaints route published (required since 19 June 2026).
- [ ] Users can request access to, correction of and deletion of their data. The process works end to end.
- [ ] Third-party SDKs and processors listed, each with a DPA and transfer basis.
- [ ] ICO data protection fee checked (owner task).
- [ ] No dark patterns, hidden fees, fake reviews or unsupported claims.
- [ ] If users can post content: Ofcom illegal content risk assessment done (owner task).
- [ ] Accessibility: alt text, contrast, keyboard navigation, form labels.
- [ ] Marketing emails have consent and an unsubscribe link. Fonts, images and icons are licensed.

If EU users are in scope, also:

- [ ] EU representative appointed and named in the privacy notice (if no EU establishment).
- [ ] Withdrawal button live for online consumer contracts (required since 19 June 2026).
- [ ] All analytics gated behind consent.
- [ ] Notice-and-action route for illegal content, if users can post content.
- [ ] EU VAT handled.

If US users are in scope, also:

- [ ] State privacy thresholds checked. Global Privacy Control honoured. Opt-out of ad tracking offered.
- [ ] No data collected from under-13s without COPPA-compliant parental consent.
- [ ] Auto-renewal: clear terms, express consent, reminders, online cancellation.
- [ ] CAN-SPAM: postal address and working unsubscribe in marketing emails.
- [ ] Sales tax handled.

## 3. Payments (before live mode)

- [ ] Webhook signatures verified. Webhook event IDs stored so redelivery is safe.
- [ ] Failed webhook alerts on. Every payment event logged (without card data).
- [ ] Idempotency keys on every charge or order creation. Tested by double submit and by retry.
- [ ] Paid features gated on the server, not only in the UI.
- [ ] Failed payments, refunds, expired cards, upgrades and downgrades handled.
- [ ] Subscription status synced to the database from webhooks, not from the redirect page.
- [ ] Billing portal, email receipts, dunning retries.
- [ ] Tax handled (tool or merchant of record). Prices shown include unavoidable fees.
- [ ] Subscriptions: cancel is as easy as sign-up, renewal and trial-end reminders exist (UK rules expected from January 2027; EU withdrawal button live since June 2026; US state auto-renewal laws. See the regional skills).
- [ ] Tested end to end as a customer in test mode, including test clocks for renewals.

## 4. Security

- [ ] Security audit skill run. All high and critical findings fixed or accepted by owner.
- [ ] Secrets scan clean. No secrets in repo history.
- [ ] Dependencies scanned. No known critical vulnerabilities.
- [ ] Security headers set: CSP, X-Content-Type-Options, Referrer-Policy, frame protection. No version headers.
- [ ] Auth: rate limits, lockout or backoff, secure password storage, session expiry, logout works on the server.
- [ ] If behind Cloudflare or a CDN: origin firewall only accepts CDN IP ranges, TLS is Full (Strict), origin IP not discoverable via DNS history, email headers or subdomains.
- [ ] Backups exist and a restore has been tested.

## 5. Operations

- [ ] One request ID across logs and traces.
- [ ] Error tracking on. Alerts for the critical user journey, based on an SLO, not on every blip.
- [ ] No personal data or high-cardinality labels in metrics.
- [ ] Sessions and other shared state are in a shared store, not on one server.
- [ ] Rollback plan written and tested once.
- [ ] No demo tunnels (ngrok and similar) in use.

## Output

```
Pre-launch audit: <project> <date>
PASS: n  FAIL: n  N/A: n  OWNER TASK: n

Failures (blocking):
1. <section.item> <evidence> <fix or owner decision needed>

Owner tasks:
1.

Accepted risks (owner signed off):
1.
```
