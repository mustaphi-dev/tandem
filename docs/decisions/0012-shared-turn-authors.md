# ADR-0012: Store a shared turn only as You, under a team model handle, or as imported

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #70 (from the PR #63 review, "Human messages never labelled")
- Changed by: ADR-0068, which also stores replies from models that stood in

## Context

In a shared session, members with `edit` access post turns to
`POST /api/shared/:owner/:id/turns`. The route checks `author` only as `z.string().max(80)`
(`server/api.ts:36`), and `appendTurns` (`server/sharing.ts`) stored every turn it received. It
stamped `by`/`byId` from the signed-in user only when `author === 'You'`. Since #60, a turn whose
author is not `You` shows an "AI" label to everyone in the session. So a member could post
hand-written text under any name, such as `Sarah`, and everyone would see it labelled AI.

What the client sends (checked on `origin/main` e7c1848):

- Own messages: `author: 'You'` (`src/store.ts:550-560`).
- Model replies: `author: agent.handle` (`core/runner.ts:35-37`).
- Imported chats: `manual: true` with any author from the file (`src/imports/session.js:60-64`).
  They render as "Imported", never "AI".

Who calls `appendTurns`: only the guest branch of the sync (`src/storage.ts:233-279`,
`metadata.guest`, which is set only for sessions joined through an invite, `src/storage.ts:170`).
The owner's own turns, including their models' replies, go through `PUT /api/records/:id` and
`writeRecord` (`src/storage.ts:291-299`, `server/api.ts:133-141`). This ADR does not change that
path. If the owner calls the shared route directly, the same rule applies to them.

On any failed request, the guest sync puts the whole session back in the queue, reports the error
and stops (`src/storage.ts:273-276` before this change). The batch is retried on the next save,
on the Retry button (`src/main.tsx:323`) and when the tab is hidden (`src/store.ts:135-143`). So a
`400` for one bad turn would block every later turn in that session from syncing.

## Options considered

1. **Allow-list in `appendTurns`, skip the rest, answer 200.** Store a turn if its author is
   exactly `You`, matches a handle in the session's saved `metadata.team`, or it has
   `manual: true`. Drop any other turn and return the count. Small and server-side. Cons: a
   member can still post hand-written text under a real team handle, and model text as `You`.
2. **Allow-list, reject the batch with 400.** Clearer to a hand-written client. But the
   real client requeues the whole batch on any error, so one bad turn would stop the session
   syncing for that guest, and their real turns would never reach the others.
3. **Server records or signs model replies.** The only way to prove a turn came from a model.
   It needs the server to run or witness every reply, including replies from a guest's own
   accounts. Too large for this fix; it would need its own ADR.
4. **Do nothing.** Any editor can make human text show the AI label to everyone.

## Decision

Option 1. `appendTurns` stores a turn only when one of these holds, and skips it otherwise:

- `author === 'You'` exactly. It is then stamped with the member's own `by`/`byId`, whatever the
  client sent.
- `manual === true` (the boolean). Any author. It renders as Imported.
- `author` equals a handle in the saved `metadata.team`, ignoring ASCII case only.

The route answers `200 { saved: true, skipped: <n> }`. A skipped turn never causes a 400. One
log line records the count and the session id, never the author or the text.

The guest sync posts `/draft` (which carries the team when models changed) before `/turns`, so a
model added in the same sync is in the saved team before its first reply arrives. If the draft
fails for a passing reason (network error, 502/503/504 or any status other than 400), the sync
stops before the turns, requeues and reports, so the retry still sends the draft first. Only when
the server refuses the draft with 400, which will repeat on every retry, are the turns posted
anyway, and the draft error is then reported and the session requeued. Without that, one refused
draft would stop all of a guest's turns: the owner's own save has no brief limit, the shared
draft route allows 8000 characters (`server/api.ts`, `draftFields`), and the guest re-sends the
brief on every sync.

How each hostile author is decided (tests in `tests/sharing.test.mjs`):

| Author sent | Result | Why |
|---|---|---|
| `You` | stored, stamped with the sender | the only human author |
| `you`, `YOU` | skipped, even if the team holds a handle `you` | the client reserves `you` as a handle (`src/models.ts:63`), but the server's `sharedHandle` does not, so a member could add one through `/draft`. Only the exact `You` is human |
| `GPT `, ` GPT`, `You ` | skipped | no trimming. A handle never contains a space |
| `''` (empty) | skipped | never a handle |
| `Former member` | skipped | contains a space, so never a handle. It is the `by` name account deletion writes (PR #32) and must not be claimable |
| `KImi` with the Kelvin sign U+212A | skipped | `toLowerCase` would turn it into `kimi`. Matching is over printable ASCII only |
| `GРT` with Cyrillic Er, `GPT` + zero-width space | skipped | not ASCII |
| `GP`, `GPTX` | skipped | whole-string match, never prefix or substring |
| `Sarah` with `manual: 'true'` (a string) | skipped | only the boolean `true` counts as imported |
| any author with `manual: true` | stored | renders as Imported, not AI |
| a `You` turn sent with `by: 'Former member'` | stored, `by`/`byId` replaced with the sender's | the stamp always wins |

Account deletion (PR #32, `server/deletion.ts`) rewrites a deleted member's stored turns to
`by: 'Former member'`, `byId: 'former-member'` and leaves `author` as `You`. This ADR filters
only new writes. Reads (`readShared`) are unchanged, so sessions that hold such turns still load.

## Why

- Skipping instead of rejecting keeps the guest's real turns flowing. The client requeues a
  failed batch whole (Context), so a 400 would make one bad turn block all later ones.
- Matching handles exactly apart from case follows `cleanTeam`, which already treats handles
  that differ only in case as the same model (`server/sharing.ts:132-135`). Limiting the case
  fold to ASCII is safe because handles are ASCII on both sides (`src/models.ts:62`,
  `sharedHandle` in `server/api.ts`). It also closes the one Unicode character whose lower case
  is an ASCII letter (U+212A).
- Imported turns are allowed with any author because they never show the AI label, and imports
  carry names from other tools that are not in the team.

## Consequences

- Good: an editor can no longer make text under an arbitrary name show the AI label to the
  session. Hostile authors are not stored.
- Bad, and accepted:
  - Model text posted as `You` cannot be detected without option 3. It is stamped with the
    sender's own name, so it claims nothing about anyone else.
  - A member can add a handle to the team through `/draft` and post hand-written text under it.
    Every turn under that handle is then labelled AI. That over-discloses AI rather than hiding
    it, and the handle shows in the session's model list.
  - If a guest removes a model from the team in the same sync as that model's reply (the writer
    batches saves for 350 ms, or longer while offline), the draft now saves the smaller team
    first and the reply is skipped on the server. The guest still sees it until they reload. The
    same happens if the owner removes the model while the guest is asking it. With the allow-list
    and the old turns-first order, the reverse case would lose replies instead: a model added and
    asked in one sync. Adding and asking is the common path, so the draft goes first. Before this
    ADR no turn was ever skipped.
  - If the draft is refused with 400, a model added in that sync is not saved, so its replies are
    skipped for as long as the draft is refused. A passing draft failure does not cause this: it
    requeues before the turns are sent.
  - The owner's routine save can drop a model a guest just added, and that model's reply is then
    skipped. `saveDraft` updates `metadata` without changing `revision` (`server/sharing.ts:204`),
    so the owner's next `PUT /api/records/:id` passes its revision check
    (`server/database.ts:62-72`) and writes the owner's whole local metadata. Its team is stale
    until the owner's 4-second poll picks up the guest's change, and the owner saves on every
    composer keystroke (350 ms debounce). So this is the likeliest way to lose a reply under this
    ADR. The lost team update existed before; what is new is that the reply is now skipped too.
    The skip log line will show it. A follow-up issue will fix it, either by making the owner's
    write merge the team or by making `saveDraft` change the revision. It is not fixed here.
  - The guest's browser does not show a skipped count. It is in the response and the server log.
- Follow-up work:
  - Other turn fields a member can still set freely through `.passthrough()`: `live`, `role`,
    `request`, `error`, `takeaway`, `by`/`byId` on non-`You` turns. Each needs its own issue.
  - The stale owner save above: merge the team on the owner's write, or bump the revision in
    `saveDraft`.
  - The brief limit mismatch: the owner's save has no limit on `brief`, `/draft` caps it at 8000.
  - If the skipped-on-removal case shows up in the log, post the turns before and after the
    draft, or keep removed handles allowed for a short time.

## Draft saves check the row they read

Added for #95 (follow-up 3 from the PR #88 review). `saveDraft` read `metadata` in one call and
wrote the whole patched object back in a second, unchecked. An owner `PUT /api/records/:id` (or
another guest's `/draft`) landing between the two was overwritten by the guest's stale copy of
every other field, such as the title.

The write now runs only if the row still holds the exact text that was read
(`... and metadata=<text read> returning id`). If no row is updated, `saveDraft` reads again and
re-applies the patch, up to 3 tries, then logs `Tandem draft save: lost every try` with the
session id and throws. The route answers 500, and the guest writer
requeues and retries as it does for any failed request. The comparison is on the `text` column,
not `jsonb`, because Postgres JSON parsing refuses the `\u0000` and lone surrogate escapes
JSON.stringify can write (ADR-0013). Version inserts run in the same transaction and only when
the row holds the text just written, so a save that loses every try leaves no version behind.
`revision` is still not changed (ADR-0013: it would lock the owner out with 409s).

Not fixed: the other direction. An owner's routine save can still overwrite a guest's brief or
draft (ADR-0013 accepts it until it is seen in practice). Test: `tests/draft-race.test.mjs`.

## Amendment, 2026-12-20: who imported a turn, and forged `by`/`byId`

Added for #76 (decisions 2 and 6 of the PR #72 review). This closes the `by`/`byId` item under
"Follow-up work" and decides the other fields in it.

Before this, a member with edit access could store a `manual: true` turn under any author, even
another member's name, and nobody could tell who imported it. `appendTurns` also kept `by`/`byId`
exactly as sent on every turn that was not `You`.

**Decision.** `appendTurns` first removes any `by`/`byId` the client sent from every turn. It then
stamps `by: <display name>, byId: <signed-in user>` on `You` turns, as before, and on
`manual: true` turns. Other turns are stored with neither field. A `manual` value other than the
boolean `true` (such as `1` or `'yes'`) is removed before storing. The filter already counts only
`true` as imported, but every reader treats any truthy value as imported (the badge in
`src/components/Transcript.tsx:76`, `core/prompt.ts:29`), so without this a member could store an
"Imported" turn under a team handle with no importer, which looks like the owner's own import. The
real client only ever sends `true` (`src/imports/session.js:62`). The import details dialog
(`src/components/Dialogs.tsx`, `importInfo`) adds "Imported by <by>" when the turn has `by`.

No new field (such as `importedBy`) is added:

- `by`/`byId` already mean "the member who put this turn in the session" (`core/types.ts:43-45`).
- The transcript and prompts read them only when `author === 'You'`
  (`core/prompt.ts:28`, `src/components/Transcript.tsx`), so rendering does not change.
- Account deletion already rewrites every turn whose `byId` is the deleted user
  (`server/deletion.ts:69`), so a stamped import is anonymised with no change there. A separate
  field would have been missed by that statement and kept personal data after deletion.

The owner's own writes (`PUT /api/records/:id`) are not stamped: the owner controls their own
session, and imports there are theirs. Their imports, and turns stored before this change, show
the dialog without an "Imported by" line. If the owner posts to the shared `/turns` route
directly, the same stamp applies to them.

The other fields a member can still send through `.passthrough()` (`server/api.ts:33-39`):

| Field | What a member can do with it | Changed here? |
|---|---|---|
| `by`/`byId` on a turn that is neither `You` nor imported | Stored, never shown | **Yes, removed.** It costs nothing, and it stops a later change from showing a forged name |
| `live` | Switches the Live/Simulated chip, and the "(simulated)" mark in prompts (`core/prompt.ts:29-33`) | No. The member can already post any text under a team handle (see Consequences) |
| `role` | Sets the role chip's text (React escapes it) | No, for the same reason |
| `request` | Hidden text on a `You` turn. It reaches simulated draft notes (`core/simulation.ts:39`) and the "Reviewing"/"Replying to" wording (`core/runner.ts:50-62`) | No. An editor can already write the draft directly through `/draft` |
| `error` | Shows "Reply failed · <text>" (`src/components/Transcript.tsx:135`) and keeps the turn out of prompts (`core/prompt.ts:44,50`) | No. It is visible to everyone, like `text` |
| `takeaway` | Feeds "Combined takeaways" (`src/editor.ts:4`) and the simulated summary (`src/workspace.js:434-437`) | No, for the same reason as `request` |

Personal data: the importer's display name and user id are now stored on imported turns. These
are the same two fields already stored on `You` turns, visible to the same session members, and
removed by the same deletion statement.

Tests: `tests/sharing.test.mjs` ("an import is stamped with the member who sent it ...") and
`tests/import-attribution.test.mjs`.

## Security and UK compliance impact

Smaller attack surface: a member can forge fewer authors. No new personal data. The log line
holds a count and a session id, not the author name or the text. Transparency improves: human
text under an arbitrary name can no longer carry the AI label. UK, EU and US results are in the
PR for #70.

## How we will know it was right

`tests/sharing.test.mjs` covers each row of the table above, the guest add-and-ask sync, and a
refused (400) draft that must not hold back turns, and a 503 draft that must requeue before the
turns so the new model's reply is kept.
Watch the server log for `Tandem shared turns: skipped`. Real clients should almost never cause
it, so a steady count means either an attack or the removal case above. Revisit if option 3
(server-recorded replies) is built.

## Amendment, 2026-12-29 (#252): a guest's long import

The server takes at most 100 messages from a guest at once, and an import can hold 1,000. The browser now sends them in parts of 100, in order, and remembers each part that was saved. The limit stays, so one request cannot carry more. Other people can see the first part of an import before the rest arrives.

## Amendment, 2026-12-29 (#248): messages that arrive before one is saved

A message is shown at once, and with several models it is saved only after one of them has read who is asked. The browser counted the saved messages from the start of the list. A message that a check brought in went to the end and was counted, so the waiting one before it was taken for saved and never sent.

The browser now remembers which messages are saved by their IDs. A message that a check returns counts as saved. A new one goes directly after the message the server returned before it, in the same answer or an earlier one (#254; `received` in `src/storage.ts`). That is the order the server keeps.
