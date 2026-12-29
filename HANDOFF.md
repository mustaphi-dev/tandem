# Handoff: issues #221, #223, #224 and #225

Branches: `agent/221-count-every-reply`, `agent/223-guest-fields`, `agent/224-delete-file-copies`, `agent/225-zero-limit`
Last updated: 2026-12-29 14:17 UTC by builder (Claude Code)

## State

done

## Done so far

- After a round, `compareReplies` in `src/compare.ts` makes one model call and `src/components/Compare.tsx` shows the card. Saved in `session.comparisons` (ADR-0021).
- This branch also holds #130 (PR #131), which was not merged yet.
- #134: `current()` in `core/turns.ts` hides replaced turns; `redo` and `edit` are in `src/store.ts` (ADR-0022).
- #132: Parallel rounds render as columns in `src/components/Transcript.tsx`; `picks` and `setAside()` keep the chosen answer (ADR-0023).
- #132 cards: styles in `src/components/answers.css`; the expanded card is local state in `src/components/Transcript.tsx`.
- #135: `readFile` in `src/documents.ts` reads PDF (`pdfjs-dist`, loaded on demand) and .docx on the device (ADR-0024).
- #142: shortcut and guide text are in `src/shortcuts.js` and `src/panels.js`.
- #144: `BUDGET` in `core/prompt.ts` is 60,000 (ADR-0025).
- #133: `server/public.ts` builds and serves the copy; the page is `src/components/PublicPage.tsx` (ADR-0026). Adds a migration.
- #133 loading: `PublicPage.tsx` reuses `.boot-agent` from `index.html`.
- #136: `src/summary.ts` decides what to fold in and asks for it; `core/prompt.ts` sends it. Deleting a file (#147) must also remove the summary.
- #147: `core/files.ts` lists and strips; `server/files.ts` deletes; `store.deleteFile` is ready for the Files page (#148).
- #148: `src/components/Files.tsx`. Next is #149, syntheses in the same list.
- #149: `savedSyntheses` in `core/files.ts`. Next is #150, a written canvas plan with no code.
- #159: `core/prompt.ts`. Next is the owner's answer on the three comparison fixes, then #150.
- #8 on `agent/8-connect-openrouter`, replaces PR #16. The owner tests a real account on preview. Next: one-time allowance, #154, then the canvas plan #150.
- #8 on `agent/8-connect-openrouter`, PR #161. The owner may need to set TANDEM_KEY again in both environments, then redeploy.
- #8 on `agent/8-connect-openrouter`, PR #161. Waiting for the owner's real sign-in on preview.
- #8 on `agent/8-connect-openrouter`, PR #161. Next: canvas plan #150.
- #8 on `agent/8-connect-openrouter`, PR #161. Next: canvas plan #150.
- #162 on `agent/162-files-and-usage`, stacked on PR #161. Next: canvas plan #150.
- #162 on `agent/162-files-and-usage` (PR #163), stacked on PR #161. Next: canvas plan #150.
- #162 on `agent/162-files-and-usage` (PR #163), stacked on PR #161. Next: canvas plan #150.
- #162 on `agent/162-files-and-usage` (PR #163), stacked on PR #161. New migration 20261227200000_account_usage. Next: canvas plan #150.
- #166 on `agent/166-one-time-tokens`, stacked on PR #163. The canvas plan is with the owner.
- #168 on `agent/168-help-dot`, stacked on PR #167. The canvas plan is with the owner.
- #172 on `agent/172-session-models-and-sharing`, stacked on PR #169; replaces PR #171. The canvas plan is saved on #150, paused.
- #175 on `agent/175-landing`. The canvas plan is saved on #150, paused.
- #175 on `agent/175-landing`. The canvas plan is saved on #150, paused.
- #177 on `agent/177-fast-landing`. The canvas plan is saved on #150, paused.
- #179: who is asked is read by a small model, limited by code (ADR-0035).
- Recents is one list; its sort button shows on hover (ADR-0036).
- A synthesis has its own public link, Word and PDF downloads (ADR-0037).
- Sessions can be locked with a PIN (ADR-0038). Stacked on #183.
- New sessions start with one model. Stacked on #186.
- Synthesis versions can be deleted (ADR-0039). Stacked on #188.
- Speech to text uses the browser's recognition (ADR-0040). Real speech still needs a person to try it.
- Recording bar redesigned; a real iPhone microphone still needs the owner's check.
- Included search needs the owner's go-ahead for a role with bedrock:InvokeTool (ADR-0041).
- A lawyer should check the notice; inactive accounts are not deleted automatically (#28 to #30).
- The privacy notice reads the theme from tandem.theme in browser storage.
- The notice's back link closes its tab or goes back when it was opened from Tandem.
- Update @aws-amplifygen3/* when Amplify ships better-auth 1.7.16 or later.
- Stacked on agent/153-packages.
- Owner must submit Anthropic's use case form in the Bedrock console before Claude Haiku can be switched on.
- Claude Haiku is limited to 10 requests a minute on this account.
- Maths written as LaTeX still shows as plain text.
- The installed app was simulated, not installed.
- Search width checked without a connected account's source menu beside it.
- None of the listed tools can be connected; logos are copied from Simple Icons (CC0), no new package.
- Tools: `server/tools.ts` works against stand-ins only. The owner must register an app with Notion, GitHub and Google and save the settings in README before it can be tried for real.
- #208 live reading: `src/live-files.ts`. Notion writing: `core/notion.ts`, `readFiling` in `src/addressed.ts`, `src/components/NotionCard.tsx`. Next: the owner allows Update content in Notion and tries it on preview, then Google Drive settings.
- Connected repositories and pages show as pills on the message box (LinkedTools); removing one is saved in Session.unlinked.
- signIn watches for a closed window, except Google's, which can report an open window as closed.
- Store.startWith opens a new session with files in its message box.
- Drive's token row also holds the IDs of the latest 20 picked files. Store.startWith was removed again.
- core/maths.ts finds equations before Markdown is parsed. tidyMarkdown holds them aside, because it removes backslashes.
- store.confirm is gone; send, retry and synthesis start straight away. A shortened file shows a notice.
- The maths instruction is shared by replies and the synthesis in core/prompt.ts.
- The CV rule is in core/prompt.ts (ADR-0048). It is not used for the synthesis.
- #222 on `agent/222-lasting-access`. `replaceLink` in `server/sharing.ts` changes the invite link when access is taken away (ADR-0050). Touches the same files as #223.
- #223 on `agent/223-guest-fields`. `viewerFields` and `editorFields` in `server/sharing.ts` decide what guests receive (ADR-0051). Touches the same files as #222.
- #221 on `agent/221-count-every-reply`. `reserve` and `settle` in `server/bedrock.ts` hold and correct tokens (ADR-0049). Touches the same test file as #225.
- #224 on `agent/224-delete-file-copies`. `withoutCopies` in `core/files.ts` also cleans the saved Shared context (ADR-0028 amendment). Older deletes need a one-off clean-up that the owner approves.
- #225 on `agent/225-zero-limit`. `limit` in `server/bedrock.ts` accepts 0 (ADR-0032 amendment). Touches the same test file as #221.

## Next steps, in order

1. Review the PR. Owner accepts ADR-0018 to ADR-0021, then rebuild `docs/INTERVIEW.md`.
2. Build #132 to #136, in the order the owner prefers.
3. #16 and #27 conflict with `main`.

## Commands to resume

```
npm ci
npm test
npm run typecheck
npm run build
```

## Tried and failed

- `npm run dev` serves a blank page (known: `installed-resolve` in `vite.config.ts`).

## Open questions

- `src/components/DraftToolbar.tsx` is not imported by the app. Remove it in its own issue?
