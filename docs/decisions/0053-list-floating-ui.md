# ADR-0053: List Floating UI and drop CodeMirror

- Status: accepted
- Date: 2026-12-29
- Deciders: owner (asked for the clean-up), builder (Claude Code)
- Issue: #237

## Context

`src/components/CodeEditor.tsx` imports `@floating-ui/react`, but `package.json` did not list it. It was installed only because BlockNote needs it, so a BlockNote update could have broken the build. Four CodeMirror packages were listed, but only the first draft toolbar used them, and no page shows that toolbar any more.

## Options considered

1. **List what is used and remove what is not.**
2. **Replace Floating UI with CSS.** Less code to install, but BlockNote brings it anyway, and the menu would have to be rebuilt.
3. **Do nothing.** The build depends on another package's choices.

## Decision

Option 1. The lockfile keeps the version that was already installed, 0.27.20 (MIT).

## Consequences

- Good: four direct dependencies fewer, and nothing new is installed.
- Bad, and accepted: none known.

## Security and UK compliance impact

Less code to keep up to date. No personal data.

## How we will know it was right

A BlockNote update does not break the code editor's menu.
