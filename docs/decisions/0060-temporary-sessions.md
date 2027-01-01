# ADR-0060: Temporary sessions stay in the tab

- Status: accepted
- Date: 2026-12-31
- Deciders: owner (asked for it and agreed the design), builder (Claude Code)
- Issue: #282

## Context

People want a chat that leaves nothing behind: not in Recents, and with models that do not become the default for the next session. Tandem saves every session to its database a third of a second after each change.

The browser already holds the whole session and sends each prompt itself. The server needs no saved session to answer.

## Options considered

1. **Keep it in the tab's memory and never send it to be saved.**
2. **Save it with a flag and an end date, and delete it later.** Survives a refresh and a phone that closes the tab. The text would be in the database and its backups, and a clean-up job would have to work every time.
3. **Keep it in the browser's session storage.** Survives a refresh, but browsers write that to the disk to restore tabs.
4. **Do nothing.** People can delete a session, but it was stored until then.

## Decision

Option 1. The store holds it in `temporary`, outside the list of sessions, so lists, search, Files, the workspace download and syncing never see it. `save` is the one place that writes a session, and it writes only sessions in that list. So nothing that finishes late can store a temporary session after it was left, or a deleted one again (changed 2027-01-01, #321).

- It starts with GPT-OSS, whatever the person usually uses, and any model can be chosen in it (changed 2027-01-01, #302). What they choose in it is not remembered.
- Its button is always in the top bar. In a session that has messages it opens a new temporary one and leaves that session as it is (changed 2027-01-01, #343).
- Refreshing, closing the tab or opening another session ends it. If something was written, the page asks first.
- "Keep session" puts it in the list and saves it whole.
- Sharing, public pages and locks need a saved session, so they are not offered until it is kept.
- No model is asked for a title, and the page title does not show one, because browsers keep those in their history.
- It is called temporary, not incognito. Model providers still receive the messages and may keep them for a time.

## Consequences

- A phone can close a tab in the background without asking, and the session is then gone.
- Used tokens are still counted, without any text.
- Turning a session temporary after typing in it deletes the saved draft. A copy can stay in the database backups for up to a day.
- A new way to save a session must go through `save`. `tests/temporary-session.test.mjs` searches every table for its text.
