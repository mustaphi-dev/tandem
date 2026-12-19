# Handoff: issue #20

Branch: `agent/20-privacy-notice`
Last updated: 2026-12-19 10:50 UTC by builder (Claude Code)

## State

partial (draft PR, waiting on owner facts in #19)

## Done so far

- `public/privacy.html`: full notice, written from the code (`migrations/`, `server/`, `src/`) and vendor docs. Light and dark via `prefers-color-scheme`.
- Links to `/privacy.html` from the sign-in/sign-up page (`src/components/AuthPage.tsx`) and the landing page (`src/components/Welcome.tsx`, styled in `src/welcome.css`).
- `tests/privacy-notice.test.mjs`: headings, recipients and storage keys, no `{{OWNER:` markers, links render. The marker test fails on purpose until #19 is answered.
- Owner answers from #19 folded in: no company named; contact email (temporary); delete-account wording; US transfers.

## Next steps, in order

1. When the owner answers #19, replace each `{{OWNER: ...}}` marker in `public/privacy.html` (list with `grep -o '{{OWNER:[^}]*}}' public/privacy.html`, markers can span lines).
2. When delete-account ships, confirm the wording under "Your rights" and remove that marker.
3. Re-run uk/eu/us-compliance on the final text, then mark the PR ready.

## Commands to resume

```
cd ../wt-20 && npm ci
node --test tests/privacy-notice.test.mjs
npm test && npm run typecheck && npm run build && ls build/client/privacy.html
```

## Tried and failed

- `vite` dev server with a scratch page fails in the browser (`react/jsx-runtime` has no `jsx` export) because of the repo's `installed-resolve` plugin. Screenshots of Welcome and AuthPage were taken from a production `vite build` of a temporary harness page instead (not committed).

## Open questions

- #19 Q1, Q5, Q6, Q8, Q9 (hosting region and transfer safeguards), Q10, and the delete-account confirmation.
- The Bedrock data retention mode on Tandem's AWS account (filed under Q6 in the page).
