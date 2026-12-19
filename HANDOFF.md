# Handoff: issue #20

Branch: `agent/20-privacy-notice`
Last updated: 2026-12-19 14:04 UTC by builder (Claude Code)

## State

partial (draft PR, waiting on owner facts in #19)

## Done so far

- `public/privacy.html`: full notice, written from the code (`migrations/`, `server/`, `src/`) and vendor docs. Light and dark via `prefers-color-scheme`.
- Links to `/privacy.html` from the sign-in/sign-up page (`src/components/AuthPage.tsx`) and the landing page (`src/components/Welcome.tsx`, styled in `src/welcome.css`).
- `tests/privacy-notice.test.mjs`: headings, recipients and storage keys, no `{{OWNER:` markers, links render. The marker test fails on purpose until #19 is answered.
- "What deletion keeps" says the account's internal ID is kept for one day to refuse open sign-ins, then deleted (from #34 / PR #35, ADR 0007 on agent/34-deletion-tombstone). Marked `{{OWNER: confirm once account-ID deletion ships}}` because #35 and the purge job #29 are not merged.
- Owner answers from #19 folded in (rounds 1–3): no company named; contact email (temporary); delete-account wording; US transfers; lawful basis wording (awaiting confirmation); 3-month retention after last visit; minimum age 18; no selling, no training. No claim about ads either way.

## Next steps, in order

1. When the owner answers #19, replace each `{{OWNER: ...}}` marker in `public/privacy.html` (list with `grep -o '{{OWNER:[^}]*}}' public/privacy.html`, markers can span lines).
2. When delete-account, the 3-month retention job and the one-day account-ID purge (#35, #29) ship, confirm their wording and remove those markers.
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

- 12 markers left (count from the marker test). List them with `node -e "console.log(require('fs').readFileSync('public/privacy.html','utf8').match(/\{\{OWNER:[^}]*\}\}/g))"`. They include: Q1 controller, Q5 lawful bases, Q6 Bedrock retention mode, Q6 server log retention, Q9 hosting region, Q9 transfer safeguards, Q10 effective date, backup retention, delete-account shipped, retention job shipped (twice), account-ID deletion shipped.
- The Bedrock data retention mode on Tandem's AWS account (filed under Q6 in the page).
