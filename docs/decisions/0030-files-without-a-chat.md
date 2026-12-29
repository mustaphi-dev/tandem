# ADR-0030: Files without a chat, and who pays for background calls

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (asked for both), builder (Claude Code)
- Issue: #162

## Context

Files are stored inside the message they were sent with (ADR-0028), so nothing could be added on the Files page. Separately, titles, comparisons and summaries were written by a model from the chat. With a connected account that could be a large model, billed to the person.

## Options considered

1. **One hidden session record per file, marked `library`.** Saving, pictures, export and account deletion already work. No migration. Two tabs adding files cannot overwrite each other.
2. **One hidden record holding every file.** Fewer records, but two open tabs would conflict.
3. **A new files table.** Cleaner for a later canvas, but needs a migration, new endpoints and a second way to delete.

## Decision

Option 1. Such records are kept apart from sessions when the workspace loads and are never listed as chats. Deleting the file deletes its record.

Titles, comparisons and summaries are written by an included model while the person has tokens left. After that, the model from the chat writes them.

## Consequences

- Good: a file can be added first and used in any chat later. Background calls stop costing the person money at a large model's price.
- Bad, and accepted: every file is loaded with the workspace, as files in chats already are. Chats that use only a connected account now also send parts of the conversation to Amazon Bedrock.
- Follow-up work: a files table if the canvas (#150) needs one.

## Security and UK compliance impact

No new kind of data. Chats on a connected account gain a recipient, Amazon Bedrock in the US, which other chats already have. The Accounts page says so, and the privacy notice (#20) must too.

## How we will know it was right

People add files before starting a chat. Move to a table if loading the workspace becomes slow.
