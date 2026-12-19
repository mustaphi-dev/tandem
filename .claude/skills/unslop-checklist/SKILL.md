---
name: unslop-checklist
description: Check that a feature or product is finished and deliberate, not AI slop, by looking for defaults, placeholders, missing states, unneeded features and unsafe defaults. Use before marking a feature done, and as part of prelaunch-audit.
---

# Unslop checklist

AI tends to build the happy path and leave defaults everywhere. Slop is not only ugly. Default configs, leaked versions and unvalidated input are security risks.

Go through every item. Mark PASS, FAIL or N/A, with evidence (file and line, screenshot path or command output). Any FAIL blocks "done".

## Product

- [ ] Every feature in the diff maps to an issue or to `GOAL.md`. Nothing extra was added "because it might be useful".
- [ ] No placeholder text: "Lorem ipsum", "Your Company", "John Doe", "example.com", "TODO", "Coming soon" shown to real users.
- [ ] No fake data shown to real users: fake stats, fake testimonials, fake user counts, fake logos.
- [ ] Copy is specific to this product. No generic marketing filler ("Unlock your potential", "Seamless experience").
- [ ] No text that explains what the UI should make obvious. Every line passes the delete test in `design-system/references/ui-copy.md`.
- [ ] Buttons say what they do. Errors say how to fix the problem.
- [ ] For new screens: a `ui-research` brief exists and the design follows its "copy, improve, avoid" lists.

## States

For each screen or endpoint in the diff:

- [ ] Loading state.
- [ ] Empty state, with a next step for the user.
- [ ] Error state that says what happened and what to do. No raw stack traces.
- [ ] Success state.
- [ ] Double submit is prevented, and the server is idempotent anyway.
- [ ] Works on a narrow mobile screen and with keyboard only.

## Defaults

- [ ] Framework default branding removed (title, favicon, default 404 page, "Powered by").
- [ ] No framework or server version in headers or error pages.
- [ ] Debug mode, verbose errors and source maps are off in production config.
- [ ] Default credentials, sample admin accounts and seed data are not in production.
- [ ] CORS is not `*` on endpoints that use cookies or auth.
- [ ] Rate limits on auth, sign-up, password reset and any endpoint that sends email or costs money.

## Input and output

- [ ] Every user input is validated on the server: type, length, format.
- [ ] File uploads: type and size checked, stored outside the web root, not executed.
- [ ] Output is encoded for its context (HTML, URL, SQL via parameters, shell never).

## Dependencies

- [ ] Each new dependency has a reason in the PR. If the standard library or an existing dependency can do it, use that.
- [ ] No abandoned packages (no release in two years and open security issues).

## Design system

- [ ] Ran the `design-system` checks: tokens only, type scale, one icon set, contrast output pasted for light and dark.

## Accessibility (quick pass)

- [ ] Images have alt text. Decorative images have empty alt.
- [ ] Form fields have labels.
- [ ] Colour contrast passes WCAG AA.
- [ ] Focus is visible.

## Output

```
Unslop: <feature or PR>
PASS: n  FAIL: n  N/A: n
Failures:
1. <item> <evidence> <fix>
```
