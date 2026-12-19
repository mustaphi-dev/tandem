---
name: testing-strategy
description: Decide what to test and how, from unit tests to end-to-end, accessibility and visual checks, so agents prove their work instead of claiming it. Use when setting up a project's tests, when a builder writes tests for an issue, and when a reviewer checks whether tests are enough.
---

# Testing strategy

A test that cannot fail is worse than no test. Every test must be able to catch a real bug.

## What to test, by layer

| Layer | Tests | Tools (see `trusted-stack`) | Share of tests |
|---|---|---|---|
| Pure logic (pricing, dates, validation, permissions) | Unit tests with many edge cases | Vitest, pytest | Most |
| Components | Render, interact, check output and accessibility | Vitest plus Vue Test Utils or Testing Library, axe | Many |
| API endpoints | Real HTTP calls against a test database, including auth and error cases | Vitest or pytest with a test DB | Many |
| Critical user journeys | End-to-end in a real browser: sign up, main task, payment | Playwright | Few, but always run |
| Accessibility | axe checks on every page in E2E, keyboard-only run of main journeys | axe-core with Playwright | Every page |
| Visual | Screenshots of key screens at mobile and desktop, light and dark | Playwright screenshots | Key screens |

## Rules

- Each acceptance criterion in the spec has at least one test that maps to it. Name the test after the criterion.
- Write the test first when fixing a bug. Show it fails before the fix and passes after.
- Test behaviour, not implementation. Do not assert on private functions or CSS class names.
- Test the unhappy paths: invalid input, no permission, expired session, network failure, duplicate submit, empty data.
- Tests do not call real external services. Use fakes or recorded responses. One separate, clearly marked smoke test may call a sandbox (for example Stripe test mode).
- No sleeps. Wait for a condition.
- Tests are independent and can run in any order.
- A flaky test is a bug. Fix it or quarantine it with an issue. Never retry it until it passes and move on.
- Coverage is a hint, not a goal. 100% coverage with weak assertions proves nothing. Check that new and changed code is covered.

## Test data

- Factories or builders for test data, not shared fixtures that many tests change.
- Never use real personal data in tests, seeds or screenshots. Use obviously fake data.

## What CI runs

On every PR: lint, type check, unit, component, API tests, and the E2E critical journeys. Visual and full accessibility runs on PRs that touch UI.

## For the reviewer

Ask:

- Would these tests fail if the feature were broken? Try breaking it mentally, or for real on a branch.
- Are error and edge cases tested, or only the happy path?
- Is anything mocked so heavily that the test only tests the mock?
