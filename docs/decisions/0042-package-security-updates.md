# ADR-0042: Update the web server package, leave better-auth to Amplify

- Status: proposed
- Date: 2026-12-28
- Deciders: owner (asked for the security fixes), builder agent (proposed)
- Issue: #153

## Context

`npm audit --omit=dev` listed 5 vulnerabilities: one in `@hono/node-server`, and one in `better-auth` counted four times because
three `@aws-amplifygen3/*` packages depend on it.

## Decision

- **Move `@hono/node-server` from 1.x to 2.2.** The fix (GHSA-rmxm-3fg6-px4f) exists only in 2.1.3 and later. The API is the same
  and it needs Node 22.12; Tandem requires 24. Tandem serves only public files, so it was not exposed.
- **Leave `better-auth` at 1.7.7.** GHSA-q747-mqgr-4gh7 affects apps that use phone number sign-in. Tandem has none.
  `@aws-amplifygen3/auth-js` 1.0.0, the latest, pins 1.7.7 exactly.

## Alternatives

- Force a newer `better-auth` with an npm override: quiets the audit, but runs sign-in on a version Amplify has not tested.

## Consequences

`npm audit` still shows 4 high. Update the Amplify packages when they bring `better-auth` 1.7.16 or later, and before ever adding
phone sign-in.
