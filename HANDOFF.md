# Handoff: auth emails and recovery cable

Branch: `fix-origin`
Last updated: 2026-12-26 15:05 UTC by builder (Cursor)

## State

partial

## Done so far

- Fast-forwarded `fix-origin` to `origin/main` at c9e27e4.
- Redrew the recovery cable in `src/space/Stations.tsx`: one even cord, hands on the cord, plug and socket separated.
- Try again now reports failure. `start()` returns whether the workspace opened, and the recovery page shows "Still unable to connect" when it did not.
- Added `email-templates/resetPassword.html` and `email-templates/verification.html` in Tandem colours.
- ADR-0017 records that Amplify ignores those templates until custom SMTP is configured. SMTP was not enabled: no mail-server credentials are available, and a bad SMTP setting would stop reset mail.

## Next steps, in order

1. Owner provides an SMTP host, from-address, and backend secrets `SMTP_USERNAME` and `SMTP_PASSWORD`.
2. Add `platform.customEmail.smtp` to `amplify.jsonc`, deploy, and send one password-reset email.
3. Deploy this branch if the owner wants the cable and retry change on the live site. This run had no AWS CLI and no AWS credentials.

## Commands to resume

```
npm ci
node --test tests/email-templates.test.mjs
npm test
npm run typecheck
```

## Tried and failed

- `npm run dev` on port 5173 serves a blank page. The console error is `jsxDEV` missing from `react/jsx-dev-runtime.js`, from the installed-resolve plugin. A temporary Vite server without that plugin rendered the recovery page.
- Live signed-in retry was not checked. No account password was used, and production deploy was not possible here.

## Open questions

- Which SMTP provider and sending domain should Tandem use?
