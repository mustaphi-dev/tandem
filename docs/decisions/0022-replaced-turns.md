# ADR-0022: Retried replies and edited messages replace earlier turns

- Status: proposed
- Date: 2026-12-27
- Deciders: owner, builder (Claude Code)
- Issue: #134

## Context

People could not retry a failed reply, ask for another one or fix a message they sent. Saved turns are only ever added: the save endpoint sends new turns by position, and collaborators receive them the same way. Changing or deleting a saved turn would need new endpoints and would race with other people's open tabs.

## Options considered

1. **Add a new turn that lists the turns it `replaces`.** Every reader shows the conversation through `current()`. No migration. The old text stays stored.
2. **Update or delete the saved turn.** The old text is gone, but every open copy of a shared session has to learn about the change.
3. **Branches, as in ChatGPT, with arrows between versions.** More useful for comparing, much more interface and state.
4. **Do nothing.** A failed reply stays a dead end.

## Decision

Option 1, for the latest round only. Editing replaces your message and the replies to it. Retrying replaces one reply in place. The model sees only what came before it, and an @name in the new reply calls nobody. A retry that fails keeps the reply you had.

A collaborator can replace model replies and their own messages. The server drops any other ID.

## Why

It keeps saving and sharing as they are. The latest round is where a retry or a typo fix is wanted, and it avoids hiding long stretches of a shared conversation.

## Consequences

- Good: works for owners, collaborators and old sessions without a migration.
- Bad, and accepted: replaced text stays in storage and in the workspace download, and collaborators' browsers still receive it. It is hidden, not deleted. Deleting the session removes it.
- Bad, and accepted: a tab opened before this release shows both versions until it is reloaded.
- Follow-up work: say in the privacy notice (#20) that edited text is kept with the session.

## Security and UK compliance impact

No new data type or recipient. Erasure works as before, by deleting the session. The server rule above stops a collaborator from hiding someone else's message.

## How we will know it was right

Failed replies are followed by a retry instead of a repeated message. Revisit if people ask to see earlier versions or to remove text for good.
