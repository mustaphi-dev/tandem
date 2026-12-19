# Progress log

Every agent appends one entry per run. Newest at the bottom. Keep entries short.

Format:

```
## YYYY-MM-DD HH:MM UTC | <role> | issue #<n> | <status: done | partial | blocked | failed>
- Did:
- Verified (command and result):
- Not verified:
- Next:
- Problems seen (for the improver):
```

---

## 2026-12-19 10:50 UTC | builder | issue #20 | partial
- Did: privacy notice page with owner markers, links from sign-in and landing page, test. Draft PR.
- Verified (command and result): `npm test` 187/188 pass, only the marker test fails (expected); `npm run typecheck` exit 0; `npm run build` exit 0, `build/client/privacy.html` exists.
- Not verified: Amplify hosting region and request logs; Bedrock retention mode on the AWS account; rendering on a deployed branch.
- Next: fill markers when #19 is answered; confirm delete-account wording when it ships.
- Problems seen (for the improver): the Vite dev server can't render components in a scratch page (installed-resolve bypasses dep pre-bundling); `src/components/auth.css` matches the ADR path rule `auth.` so any styling change there needs an ADR.
