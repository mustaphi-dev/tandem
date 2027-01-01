# ADR-0028: Build the file list from sessions, and delete a file everywhere at once

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (approved one workspace, a file library and a real delete, 2026-12-27), builder (Claude Code)
- Issue: #147

## Context

Files sit inside the message they were sent with, in Shared context, or in `draft_images`. People cannot list or delete them. Saved messages were only ever added, never changed (ADR-0022).

## Options considered

1. **Build the list from the sessions the app already loads, and add one delete route.** Covers every existing file. No second copy to keep in step.
2. **A `files` table, with messages pointing to it.** Cleaner on paper. Needs a migration of every message, and changes prompts, sharing, imports and public pages.
3. **A `files` table beside the messages.** Two copies of the same facts, which can disagree about what was deleted.

## Decision

Option 1. `savedFiles()` in `core/files.ts` makes the list. `DELETE /api/shared/:owner/:session/files/:id` (`server/files.ts`) removes the contents and the name from the messages, Shared context, the message box, drafts, saved versions, covers and `draft_images`, in one transaction. The message keeps a "File deleted" mark. The running summary (ADR-0027) goes too.

- The session's owner can delete any file in it. A guest can delete only files they sent.
  Amended 2026-12-29 (#246): a message can name any file ID, so it does not prove who sent the file. A guest's delete changes only the messages that guest sent. Every other copy stays: in Shared context, the message box, drafts, versions and other people's messages. `gone` is set only when there is no other copy. If there is one, an open tab shows the guest's file, and can give it to the models, until it is reloaded.
- A delete by the owner gives the session a new revision, so a tab with an old copy must reload before it can save.
- `gone` in the session's record tells open tabs to drop the file at their next check.

The proposal to the owner said each file would get its own record. This gives the same result without one.

## Consequences

- Good: it works for files uploaded before today, with no migration.
- Bad, and accepted: it cannot be undone. Text a person or model copied from the file into a message or a synthesis stays.
- Bad, and accepted: a photo reused in another session before today counts as a separate file. New copies remember their source in `from`.
- Follow-up work: move to a table when files exist outside a session (boards, #150) or loading every session gets slow.

## Security and UK compliance impact

- Helps with UK and EU GDPR erasure (Art 17): people can remove one file without deleting a session.
- Database backups keep a deleted file until they expire. The privacy notice (#20) must say how long.
- Strangers get 404. A guest who tries another person's file gets 403.

## How we will know it was right

No deleted file comes back. Revisit when boards need a home.

## Amendment, 2026-12-29 (#224)

Each synthesis version keeps the Shared context it was written from, as JSON text with the files inside. So do the open draft and a synthesis under review. Deleting a file now removes it from those copies too (`withoutCopies` in `core/files.ts`). A guest's delete still leaves saved versions alone, as before.

Files deleted before this change can still be in older versions. Clearing them needs a one-off job on the database, which the owner has to approve.

## Amendment, 2026-12-29 (#236)

`scripts/clear-deleted-files.ts` is that one-off job. It counts first, and clears only with `--write`. The owner runs it.

- It finds deleted files by the "File deleted" marks in people's own messages and by the session's `gone` list, which holds the last 200.
- It never clears a file that is still in a message, the message box, Shared context or the draft's pictures.
- Bad, and accepted: it leaves every deleted file that a guest sent, also when the owner deleted it. The mark does not say who deleted a file, and a guest's delete leaves saved versions alone. The script says how many it left, and in which sessions. Only the session's owner can delete those versions, in the app.
- It names a session it cannot read, changes nothing in it and goes on with the next.
- A file removed from Shared context long ago, with no mark in a message and no longer in `gone`, cannot be recognised and stays in old versions.
- Each changed session gets a new revision, so an open tab must reload before it can save, and a reply arriving then can be lost. A guest's open tab can save an old review back. So run it at a quiet time and count again.
- Database backups keep the old text until they expire.

## Amendment, 2026-12-29 (#260)

A save that was on its way during a delete could store the file again. The server now checks the `gone` list when it stores messages (`appendTurns`) and drafts (`saveDraft`), and takes the deleted files out. The rest of the save is kept. Both write only if the session is unchanged since they read it. The delete locks the session and starts again if a message or version with the file changed after its own read, also when two people delete at once.

The owner's save (`writeRecord`) does the same check and keeps the stored list. A guest's delete leaves the session's revision as it is, so the owner's open tab can save before it has heard of the delete. Without this it would replace the list. A file is always added under a new ID, so an ID on the list is never in use again.


- A summary can repeat what a file said. So a tab sends the deleted files it knows of, and its summary is left out while the session has others. A tab opened before this change sends none, so it cannot save a summary in a session with deleted files until it is reloaded.
- `gone` holds the last 200 files. An older one is not checked.
- Text that a person or model copied from the file still stays, as above.

## Amendment, 2027-01-01

When a guest deletes a photo they sent, the stored picture now goes too, if no other message, version, draft or Shared context names it. Before, only the message changed: the picture stayed in `draft_images`, and everyone in the session could still open it by its address. A picture that something else names stays, because a message can name any ID.

`scripts/clear-deleted-files.ts` also deletes the pictures that were left behind this way. The owner runs it once on each database.
