# ADR-0070: Guests can fill a session only so far

- Status: accepted
- Date: 2027-01-01
- Deciders: owner (by merging), builder
- Issue: GHSA-mjfq-8mrc-3v9p

## Context

A browser loads all of a person's sessions when Tandem opens. Each request is limited to 8 MB, but nothing limited how much a guest who can edit could add with many requests. Enough of it would stop the owner from opening Tandem at all, also their other sessions.

The owner wants no limits on what people do in their own sessions.

## Options considered

1. **A limit on a session's size, for guests only.** One number, checked where guests save.
2. **Limits on each message, synthesis and field.** Many numbers, and many small messages still add up.
3. **Load a session only when it opens.** Right in the long run, and it helps with large workspaces too. It changes search, the Files page and syncing between devices.

## Decision

Option 1. `guestLimit` in `server/sharing.ts` is 25 MB of stored text: the session's record, messages and saved syntheses. Past it, a guest's messages and changes are refused with a 413 that says the session is full. The check runs while the session is locked, so requests sent at the same moment cannot pass it together. The last request can go over by what it holds, at most 8 MB.

- The owner is never refused. What the owner adds counts towards the 25 MB.
- Guests can still read and delete files, and deleting makes room.
- A refused message stays in the guest's tab, with the reason.

## Consequences

- Good: 33 MB is the most a guest can bring a session to. Reading 33 MB took the server 80 ms and about 120 MB of memory on a laptop with an in-memory database, and 100 MB took 256 ms.
- Bad, and accepted: a guest in a session that its owner filled past 25 MB cannot write there.
- Bad, and accepted: someone who is a guest in several of one owner's sessions can fill each of them.
- Pictures are not counted. They are stored apart and load one by one, so they do not stop Tandem from opening.
- Follow-up work: option 3, when workspaces get slow to open.

## Security and UK compliance impact

Closes a way for a guest to deny the owner access to their own data. No new personal data.

## How we will know it was right

No guest meets the limit in normal use. Revisit if someone does.
