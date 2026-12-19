---
name: senior-review
description: Review a diff or codebase as a senior engineer, checking failure modes, idempotency, state, observability, leaks and honesty, with evidence for every finding. Use on every PR, and on any AI-generated backend, form, payment flow or integration.
---

# Senior review

Review as a senior engineer, not a syntax checker. Do not rewrite the code first. Give the findings list first.

Every finding needs a file and line, a command and its output, or a primary source link. A finding with no evidence is not a finding. "Looks good" is not allowed.

## 1. Failure modes

For each request, job or user action in the diff, walk through three cases:

- it works,
- it fails,
- it works but the response is lost (timeout, dropped connection, crash after commit).

What does the user see in each? What does the system do?

## 2. Idempotency

- List every "create" or side-effect operation: orders, charges, emails, invites, bookings, tickets, comments, webhooks received.
- For each: is there an idempotency key? Where is it generated (once per user intent, not per attempt)? Where is it stored with the result? Where is it checked?
- Webhook handlers: is the event ID stored so a redelivered event is not processed twice? Is the signature verified?

## 3. Retries and dependencies

- What is retried? With backoff and jitter? With a cap?
- What happens if a dependency is down? Is there a timeout? A circuit breaker or fast failure?
- Is anything retried that is not safe to repeat?

## 4. State

- Is anything stored on local disk or in process memory that another server would need? Sessions, uploads, rate-limit counters, caches that must be shared.
- What breaks if two copies of this app run behind a load balancer?
- What breaks if this server is killed right now?

## 4b. Scale readiness

- Are the day-one patterns in `system-design` applied (stateless, idempotency, timeouts, constraints, pagination, tenant scoping, background jobs for slow work)?
- Is anything added early without a measured signal (a cache, a queue service, a new database)? If so, request the ADR that justifies it.
- Any read-modify-write on shared records without a concurrency strategy?

## 5. Data

- Database queries: indexes for new query patterns? N+1 queries? Unbounded queries with no limit?
- Migrations: reversible? Safe on a live table? Backfill plan?
- Transactions where two writes must both happen or neither?

## 6. Security

- Input validation at every boundary. Output encoding.
- Auth and authorisation checked on the server for every new route, not just hidden in the UI.
- Secrets in code, config, logs, error messages or responses.
- Headers and versions leaked (`X-Powered-By`, `Server`, stack traces).
- New dependencies: maintained? Known vulnerabilities? Needed at all?
- Cookies: `HttpOnly`, `Secure`, `SameSite` set deliberately. Explain each choice.

## 7. Observability

- Is there one request ID across logs and traces?
- Are errors logged with enough context to debug, and without personal data?
- Any metric labels with high cardinality (user ID, email, full URL)? Those belong in logs or traces, not metrics.

## 8. Honesty

- What in this diff did the author claim but not show evidence for?
- Any invented API, flag, version or config option? Check against current docs.
- Anything you are not sure about. List it.

## Output

```
Senior review: <PR #n>

Blocking:
1. <file:line> <problem> <evidence> <fix>

Should fix:
1.

Questions for the author:
1.

Could not verify:
1. <what> <why>

Verdict: APPROVE | REQUEST CHANGES
```

APPROVE only with zero blocking items and nothing in "Could not verify" that touches security, money or personal data.
