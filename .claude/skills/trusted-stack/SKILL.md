---
name: trusted-stack
description: Choose libraries and tools that are proven, maintained and safe, and avoid adding dependencies that are not needed. Use when starting a project, before adding any dependency, when picking a UI component library, and when reviewing a PR that adds a package.
---

# Trusted stack

Every dependency is code you did not write, running with your permissions. Add as few as possible, and only ones that pass the checks below.

## Before adding any dependency

Answer each in the PR. If any answer is "no" or "unknown", do not add it without an ADR and owner approval.

1. **Needed?** Can the platform, the standard library, or a dependency already in the project do this? (For example: `fetch`, `Intl` for dates and numbers, `URL`, `crypto.randomUUID()`, CSS for most animation.)
2. **Maintained?** A release or meaningful commit in the last 12 months. Issues get responses.
3. **Used widely?** Large download counts and dependents. Not a fork of a fork.
4. **Safe?** No unfixed high or critical advisories (`npm audit`, `pip-audit`, GitHub advisories, OSV). Run the `supply-chain-risk-auditor` vendor skill if approved.
5. **Licence OK?** MIT, Apache-2.0, BSD, ISC or MPL-2.0 for most uses. Flag GPL or AGPL to the owner. Flag no licence as "do not use".
6. **Small enough?** Check bundle size for front-end packages. Prefer packages that let you import only what you use.
7. **Typed?** Ships its own TypeScript types, or has maintained types.
8. **Name checked?** The exact package name matches the official docs. Typosquatting is common.

## Pick one per job

Do not install two libraries that do the same job (two component libraries, two date libraries, two state stores). Record each choice in an ADR.

`references/libraries.md` lists well-established options by job and stack, with notes on what was verified. It is a starting point, not a whitelist. Check the current version and status before adding anything.

## Pinning and updates

- Commit the lock file. Install with the lock (`npm ci`, `pnpm install --frozen-lockfile`, `pip install -r` with hashes where possible).
- Let Dependabot or Renovate open update PRs. The reviewer checks the changelog for breaking changes.
- Never run install scripts from packages you have not checked. Consider `--ignore-scripts` in CI where the stack allows.
