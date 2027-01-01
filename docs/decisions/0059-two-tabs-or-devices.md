# ADR-0059: A refused save is combined with the newer copy

- Status: accepted
- Date: 2026-12-31
- Deciders: owner (asked for the fix), builder (Claude Code)
- Issue: #278

## Context

Every record has a revision, and a save with an old one is refused (409). The page then said "Edited in another tab" and offered Retry, which sent the same old revision and could never work. It happened in ordinary use:

- A phone and a computer had the same session open. Unsent text is saved with the session, so typing on one was enough to refuse the other.
- One tab saved, but the answer was lost. Its next try was refused because of its own save.
- Since #271 a model choice is also written to the settings, so tabs on different sessions could refuse each other.

## Options considered

1. **Combine in the browser after a refusal.** The tab knows what it last saved, so it can tell its own changes from the others.
2. **Combine on the server.** It does not know what a tab started from, so it would need to store old copies.
3. **Ask the person which copy to keep.** Most clashes are a title, unsent text or a setting. A question for each is worse than the problem.
4. **The last save always wins.** Loses messages' context, drafts and models without a word.
5. **Live updates to every tab.** Needs a connection or polling for every open tab. Not needed to stop the loss.
6. **Do nothing.**

## Decision

Option 1. After a 409 the tab reads the record (`GET /api/records/:id`), combines the two and saves again, at most three times.

- **Changed in one place:** that change is kept.
- **Changed in both:** this tab's value stays. Lists of files, accounts and models keep what each side added and drop what either removed.
- **Messages and versions:** all are kept. They were already only ever added.
- **Unsent text:** clearing it here does not clear text being typed elsewhere.
- **A synthesis draft changed in both:** this tab's stays open. The other is kept as a version, "Draft from another device".
- **Models of a session:** come from this tab only if the person chose them here, as in ADR-0013.
- **Deleted elsewhere:** the session is closed here with a message. It is not brought back.

A save can be stored and still come back with a 5xx answer. The tab then treats it like a save without an answer, so it knows its own change when it sees it (added 2027-01-01, #329).

When a tab comes to the front it asks for the list of revisions (`GET /api/records`) and reads only what changed.

In a shared session, a check for changes does the same for Shared context while something here is not saved yet. Before, the server's copy replaced what was being typed (added 2027-01-01, #324).

## Consequences

- Good: no message in ordinary use, and Retry is only shown when it can work.
- Bad, and accepted: two people cannot type in the same unsent message. The one who saves last wins. Two tabs that both stay in front see each other's changes at their next save, or when one is opened again.
- Bad, and accepted: unsent text in a session that was deleted on another device is lost with it.
- A tab opened before this release still shows the old message until it is reloaded.

## Security and compliance impact

Both new routes return only the signed-in person's own records, and a locked session needs its key, as for saving. No new data is stored. The tab keeps a copy of each record's fields in memory. It reduces accidental loss of what people wrote (UK and EU GDPR Art 5(1)(f)).

## How we will know it was right

`tests/two-devices.test.mjs` passes, and nobody reports lost text or "being changed somewhere else too".
