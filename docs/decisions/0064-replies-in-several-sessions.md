# 0064: Replies in several sessions at once

Status: accepted
Date: 2027-01-01

## Context

The browser kept one running reply for the whole workspace. A message in one session had to wait for the reply in another. A synthesis that a message asked for was not written when another reply was running or an edit was open, although the model had said it would be (#313).

## Decision

**One run for each session.** The store keeps the running replies by session. Stop, the live text, the draft being written and the ring in the sidebar belong to their own session. Work in a session that isn't on screen never opens or closes anything on screen. Locking or deleting a session, and deleting a file, wait only for the sessions concerned.

**Still one in a session.** A second message in the same session waits, because the next reply has to read the one before it.

**Open work on the synthesis is built on.** If an edit is open when a model is asked to write, the edit is saved as a version first and the model continues from it. If changes are waiting for review, the new ones include them, without those already rejected. A picture added during an edit goes into the saved version and the edit, so neither **Cancel** nor **Save changes** loses it. A synthesis asked for is written after any message sent in the meantime.

## Consequences

- There is no limit on how many sessions reply at once. The server already counts included tokens for each request, and providers have their own limits.
- Closing the tab still ends every reply that is running. The browser warns first.
- Changes from another device are picked up once no session is replying.

## Alternatives

- Run replies on the server, so they continue after the tab closes: a much larger change, and it would hold people's keys and prompts for longer.
- Queue a second message in the same session: possible later, and not needed for this.
