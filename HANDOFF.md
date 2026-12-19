# Handoff: issue #59

Branch: `agent/59-ai-act-adr`
Last updated: 2026-12-19 18:10 UTC by builder (Claude Code)

## State

done: ADR-0011 now says production is public and Art 50 applies now; waiting for owner acceptance and #61

## Done so far

- `docs/decisions/0011-ai-act-classification.md`: role, one row per AI feature, duties table (Art 4, 5, 6/Annex III, 50(1)-(5)), marking facts, dates, UK and US position, "Not verified", "Revisit when".
- PR #64 review (6424611433) fixed: 50(1)/(5) shown as unmet until PR #63 merges; Grok-through-Converse marked untested with a test recipe; market date taken from the owner's #19 answer (not live, duties due before launch); titles tension, para (148), para (40), Simulated badge and Art 3(3) wording fixed.
- 2026-12-19 18:10: merged origin/main. Owner said `production` is public (#19, PR #64), so ADR-0011 now says 50(1), (2), (5) apply now: 50(1) met once PR #63 merges, 50(5) partly (drafts #67, exports #68 unlabelled), 50(2) open on #61. Search rows record the #45 decision (AWS AgentCore Web Search, model decides).
- Read G1 (Art 50 guidelines), G2 (Code of Practice), G3 (Omnibus Council text), G4 (Bedrock watermarking), Anthropic's marking page, and OpenRouter's API reference and openapi.json.

## Next steps, in order

1. Reviewer checks PR against #59 "Done when".
2. Owner answers #61; record the chosen marking approach in ADR-0011 (or a successor).
3. Owner accepts ADR-0011; then rebuild `docs/INTERVIEW.md` with interview-explainer.
4. Improver: update `eu-law.md` G rows (lines 65-67) from the sources in ADR-0011.

## Commands to resume

```
npm ci
bash scripts/check-adr.sh origin/main
npm test
```

## Tried and failed

- EUR-Lex (`eli/reg/2026/1744/oj`, `CELEX:32024R1689`): empty HTTP 202 to curl. Official AI Act text not read.
- leginfo.legislature.ca.gov: HTTP 403 to curl and WebFetch. California AI Transparency Act read from a law-firm summary only.

## Open questions

- Does OpenRouter forward `x-openai-watermark` or a `watermark` body field? Not documented.
- When did the `production` deployment first become public? Unknown; does not change what applies now.
- Does Bedrock Converse forward Grok's `watermark` via `additionalModelRequestFields`? Untested.
