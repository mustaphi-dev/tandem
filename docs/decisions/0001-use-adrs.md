# ADR-0001: Record decisions as ADRs

- Status: accepted
- Date: 2026-12-19
- Deciders: owner

## Context

Agents write most of the code. Without a record, the reasons behind design choices are lost. That makes the code hard to maintain, hard to review, and hard to explain in an interview.

## Options considered

1. **ADRs in the repo**: one short markdown file per decision, next to the code. Reviewed in the same PR.
2. **Wiki or Notion**: easy to write, but drifts from the code and agents may not read it.
3. **Code comments only**: close to the code, but no place for rejected options and trade-offs.

## Decision

Use ADRs in `docs/decisions/`, one per decision, using `0000-template.md`.

## Why

They live with the code, agents read them at the start of a run, and CI can check that risky changes come with one.

## Consequences

- Good: decisions are searchable and reviewable. `docs/INTERVIEW.md` is built from them.
- Bad, and accepted: some overhead per risky PR.
- Follow-up: `scripts/check-adr.sh` enforces it in CI.

## Security and UK compliance impact

Positive. Each ADR has a section for security and UK compliance impact, so those effects are considered before code is merged.

## How we will know it was right

The reviewer stops finding unexplained architecture changes. The owner can answer "why" questions about the project from `docs/INTERVIEW.md` alone.
