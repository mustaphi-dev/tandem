---
name: ship-and-operate
description: Deploy safely and run the product after launch, covering environments, CI/CD, secrets, feature flags, rollbacks, observability, alerts, backups, incidents, postmortems, dependency updates and performance budgets. Use when setting up deployment, before the first launch, after an incident, and in the weekly maintenance run.
---

# Ship and operate

## Environments

- At least: local, preview (per PR), and production. Add staging when there are real users or payments.
- Production config differs from others only through environment variables. Same build artefact everywhere.
- Preview and staging never use production data. If they need realistic data, generate it.
- Secrets live in the host's secret store, never in the repo. Rotate any secret that touched a log, a commit or a chat.

## Deploying

- Every deploy comes from a commit on `main` that passed `ci-gate`.
- Deploys are automatic after merge, or one command. No manual server edits.
- Risky changes go behind a feature flag. Turn on for yourself, then a small group, then everyone.
- Every deploy can be rolled back in one step. Test the rollback once before launch.
- Database migrations run before the new code needs them and stay compatible with the old code for one release (see `api-and-data`).

## Observability (set up before launch)

- One request ID per request, passed through every service and included in every log line.
- Structured logs (JSON). No personal data, secrets or tokens in logs.
- Error tracking with source maps uploaded privately (not served publicly).
- Metrics for the critical journeys: request rate, error rate, latency (p50, p95). Keep labels low-cardinality: no user IDs, emails or full URLs.
- An uptime check from outside your host.

## Alerts

- Alert on symptoms users feel (error rate, latency, failed payments), not on every CPU spike.
- Set a target for the critical journey (for example 99.5% of checkout requests succeed over 30 days) and alert when you are burning through it fast.
- Every alert says what to check first. If an alert never leads to action, delete it.

## Backups

- Automatic daily database backups, kept for a set period that matches your retention policy.
- Test a restore before launch and then every quarter. An untested backup is a hope, not a backup.
- Backups are encrypted and stored separately from production.

## Incidents

When something breaks:

1. Stop the harm first: roll back, turn off the flag, or take the feature offline.
2. Tell affected users plainly if they noticed or were affected.
3. If personal data was exposed, the owner must decide quickly on regulator notification. UK GDPR expects notice to the ICO within 72 hours where required (see `uk-compliance`; check `eu-compliance` and `us-compliance` if in scope).
4. Write a short postmortem in `docs/postmortems/YYYY-MM-DD-title.md`: what happened, impact, timeline, root cause, what we change so it cannot happen the same way again. No blame.
5. Turn each follow-up into an issue.

## Maintenance (weekly, can be a scheduled agent)

- Merge dependency update PRs after CI passes and the changelog is checked.
- Run a dependency vulnerability scan. Fix critical and high findings within a set time.
- Check performance budgets: page weight, JS size, Largest Contentful Paint, and slowest API endpoints. Open an issue when a budget is exceeded.
- Check error tracking for new or rising errors.
- Review the compliance reference files: anything last checked more than 90 days ago gets re-checked by the improver.
- Delete unused feature flags, dead code and unused dependencies.

## Performance budgets (starting points, adjust per project)

| Measure | Budget | Status |
|---|---|---|
| JavaScript sent on first load | Under about 200 KB compressed for an app, less for a content site | Convention |
| Largest Contentful Paint | 2.5s or less (Google's "good" threshold) | Not re-verified |
| Interaction to Next Paint | 200ms or less (Google's "good" threshold) | Not re-verified |
| Cumulative Layout Shift | 0.1 or less (Google's "good" threshold) | Not re-verified |
| API p95 latency for main endpoints | Under 300 to 500ms | Convention |
