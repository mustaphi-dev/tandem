# Handoff: issue #59

Branch: `agent/59-ai-act-adr`
Last updated: 2026-12-19 15:30 UTC by builder (Claude Code)

## State

done (ADR-0011 proposed; waiting for owner acceptance and #61)

## Done so far

- `docs/decisions/0011-ai-act-classification.md`: role, one row per AI feature, duties table (Art 4, 5, 6/Annex III, 50(1)-(5)), marking facts, dates, UK and US position, "Not verified", "Revisit when".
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
- Was Tandem on the EU market before 2 Aug 2026? Repo history starts 2026-12-12.
