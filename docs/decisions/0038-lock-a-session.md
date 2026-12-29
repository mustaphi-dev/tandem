# ADR-0038: Lock a session behind a PIN

- Status: proposed
- Date: 2026-12-28
- Deciders: owner (asked for locked sessions, and how ChatGPT does it), builder (Claude Code)
- Issue: #184

## Context

The owner wants to lock a session, so that someone else at the same screen can't read it. ChatGPT has a 4-digit PIN and a separate list; forgetting the PIN there loses the locked chats.

## Options considered

1. **Hide it in the page.** Simple, but the messages would still be sent to the browser.
2. **Hold it on the server until the PIN is right.** More routes to guard, but nothing is in the page to find.
3. **Encrypt it with the PIN.** Four digits are too few to protect encrypted data, and a forgotten PIN would lose it.

## Decision

Option 2. `tandem.sessions.locked` marks a session. `tandem.locks` holds one salted scrypt hash per person. The workspace response has only the number of locked sessions. The right PIN returns them with a key that lasts a day and is kept in the tab's memory; reading, saving and unlocking need it. Five wrong PINs stop all tries for 15 minutes. A forgotten PIN is reset with the account password, and nothing is lost. A shared, public or published session can't be locked.

## Consequences

- Good: works like ChatGPT, without the data loss.
- Bad, and accepted: a version of Tandem from before this one ignores the lock, so after a rollback locked sessions show in the normal list.
- Bad, and accepted: a picture in a locked session still opens at its exact address for its signed-in owner, because image tags can't send the key. The address has two random ids, which the server doesn't list while the session is locked.
- Titles and small tasks still go to the AI provider as in any session. The lock is about who can read it here.

## Security and UK compliance impact

This protects against someone using a signed-in browser. It is not encryption: Tandem's operator can still read the data, and the account password opens everything. The PIN hash is deleted with the account.

## How we will know it was right

People lock sessions and don't write in about lost ones.
