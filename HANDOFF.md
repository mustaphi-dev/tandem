# Handoff: issue #124

Branch: `agent/124-workspace-redesign`
Last updated: 2026-12-26 17:00 UTC by builder (Claude Code)

## State

done

## Done so far

- One token layer: light values in `:root` (`src/style.css`), dark values in `src/theme.css`. Workspace styles use tokens only, and a test enforces it.
- Rebuilt the sidebar, top bar, conversation, composer, Shared context, synthesis panel, search, dialogs, menus, Settings and Integrations on it.
- `src/panels.css` and `src/react.css` are gone. Their rules live with the components they style.
- Message lines, matching suggestion-list widths and quiet field edges, from owner feedback.
- The homepage uses the workspace message box through `HomeDraft` (`src/home.ts`). Integrations has Models and Tools. Tools lists accounts to link, and linking is not built. GitHub files attach by public link (`server/github.ts`, ADR-0019 proposed).
- The import window is gone, at the owner's request. The message box takes pasted conversations and ChatGPT or Claude exports instead (`src/imports/chat.ts`): they wait as one item and become separate imported messages on send. Other long pastes and GitHub or Drive links pasted into the message box become attachments (`pasteKind` in `core/attachments.ts`). Older sessions keep their "Imported" labels.
- ADR-0018 (proposed) records the token decision.

## Next steps, in order

1. Review the PR. Owner accepts ADR-0018 and ADR-0019, then rebuild `docs/INTERVIEW.md`.
2. #16 and #27 touch some of the same files. Whichever merges second needs a rebase.

## Commands to resume

```
npm ci
npm test
npm run typecheck
npm run build
```

## Tried and failed

- `npm run dev` serves a blank page (known: `installed-resolve` in `vite.config.ts`). Screens were checked with a throwaway Vite server using `configFile: false`.

## Open questions

- `src/components/DraftToolbar.tsx` is not imported by the app. Remove it in its own issue?
