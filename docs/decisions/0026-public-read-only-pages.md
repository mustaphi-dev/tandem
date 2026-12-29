# ADR-0026: Publish a read-only copy of a session

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (approved what it shows, 2026-12-27), builder (Claude Code)
- Issue: #133

## Context

Every shared session needs an account, so nobody outside Tandem can see a result. The owner asked for a link anyone can open, showing the conversation and synthesis with first names only, with Shared context and files private, and off until turned on.

## Options considered

1. **A copy made when the owner publishes.** Later messages stay private until the owner updates it. This is how ChatGPT shares chats.
2. **A live view.** Always current, but anything typed later is public at once, and private fields must be filtered on every read.
3. **A public role on the existing invite.** Reuses code, but opens the signed-in API to people without an account.

## Decision

Option 1, in the new table `tandem.public_pages`. `server/public.ts` lists each field that is copied, so a new private field stays private. Requests are answered before sign-in in `server/runtime.ts`, on two addresses only: read one page, and report it.

The link is `/#read=<token>`, with 144 random bits. The part after `#` is not sent to servers or indexed by search engines, and the data also carries `noindex`.

Left out of the copy: surnames, account IDs, message IDs, models' account details, files and their names, Shared context, unsaved drafts, older versions, failed replies, edited or retried text, and answers the owner did not choose.

## Consequences

- Good: judges and clients can open a result with no account.
- Bad, and accepted: a copy can go out of date, and people can save what they read before the link is turned off. An address or name typed in the chat itself is shown.
- Follow-up work: someone must check the reports (query in the README). There is no email alert yet.

## Security and UK compliance impact

- Publishing is a choice by the session's owner, off by default, and ends with the link, the session or the account. If a collaborator deletes their account, pages holding their messages come down.
- Collaborators are not asked before the owner publishes. The first name and messages they wrote are shown. The privacy notice (#20) must say so.
- Public user content needs a way to report it (EU DSA Art 16; UK Online Safety Act illegal content duties). Every page has a Report button. The UK risk assessment is the owner's to complete before launch.
- Reports hold whatever the reporter types, up to 1,000 characters and 50 a page, and are deleted with the page.

## How we will know it was right

People share links and few are reported. Revisit if owners expect later messages to appear on their own.
