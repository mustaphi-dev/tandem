# ADR-0013: The owner's save sends a shared session's models only when the owner chose them

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #77 (from the PR #72 review, should-fix S1)

## Context

ADR-0012 stores a shared turn under a model handle only if that handle is in the saved team.
It accepted one known way to lose a reply, "the owner's routine save":

- A guest's `POST /api/shared/:owner/:id/draft` (`saveDraft`, `server/sharing.ts`) rewrites the
  session's `metadata`, including `team`, `roles`, `lead` and `target`, without changing
  `revision`.
- The owner's next `PUT /api/records/:id` (`writeRecord`, `server/database.ts`) therefore passes
  its revision check and writes the owner's whole local `metadata`. The owner's team is stale until
  their 4-second poll (`src/main.tsx`) sees the guest's change, and the owner saves on every
  composer keystroke (350 ms debounce, `enqueue` in `src/storage.ts`).
- So a model the guest just added is removed again, and the guest's reply from that model is then
  skipped by `appendTurns`. The PR #72 review reproduced it: owner `PUT` 200, guest reply
  `{ saved: true, skipped: 1 }`. On `main` before this ADR, the new test
  `tests/owner-team-save.test.mjs` shows the same loss: the owner's save without a team leaves the
  stored session with no team at all.

The guest side already follows a rule for this: its writer sends `team`/`roles`/`lead` only when
`modelEdits` holds the session, meaning this person chose the models (`src/storage.ts`, guest
branch of `drain`). The owner's model choices already call `modelsChanged`
(`src/store.ts` `input`, `choose`, `configured`, `send`; `src/components/Dialogs.tsx` "Save
roles"), and the owner's poll keeps a pending choice (`keepModels`, `src/store.ts` `poll`). One did
not: "First to respond" in Settings also sets the open session's lead
(`src/components/SettingsPage.tsx`). This ADR adds the call there. Importing a chat into an
existing session does not change its models: `makeSession` copies the target's team, roles, lead
and target unchanged (`src/imports/session.js`, `{...target, ...}`), so it needs no call.

`target` is part of the same group. It is only set by `migrate` and `addMember`
(`src/models.ts`), by `prepareWorkspace` on load (`src/library.js`) and by `saveDraft` on a guest's
model change. Every one of those is a model change or a reset to `all`, so it follows the team.

## Options considered

| Option | Stops the overwrite? | Cost | Verdict |
|---|---|---|---|
| `saveDraft` changes `revision`, so the owner gets a 409 and merges | Yes, but nothing merges on a 409. The route answers "Edited in another tab. Download your copy before reloading." (`server/api.ts`). The owner's writer reports it and requeues with the same old revision, so every later owner save also gets a 409 until reload. Every guest edit would lock the owner out | A new 409 refetch-and-merge path in the client | Rejected |
| **The owner's save sends the model fields only when the owner chose the models. The server keeps the stored ones when they are left out** | Yes, for the team | A few lines in the writer, plus the merge inside the existing `UPDATE` | **Chosen** |
| The server merges the two teams (union) | No: it cannot tell a removal from a stale copy | - | Rejected |
| Do nothing | No. ADR-0012's likeliest reply loss stays | - | Rejected |

## Decision

A writer sends a session's model fields (`team`, `roles`, `lead`, `target`) only when this person
chose them. For the owner this applies to sessions with `shared: true` that already have a
revision. Unshared sessions send them on every save, as before.

On the server, `writeRecord` treats a patch with no `team` key as "keep the stored model fields".
The `UPDATE` reads them from the row it is updating and splices them into the new `metadata`, in
the same revision-checked statement. There is no separate read, so nothing can change between the
check and the write. When `team` is present, the patch wins as before. Inserting a new session is
unchanged.

The merge is done on JSON text, not `jsonb`. Postgres JSON functions refuse two kinds of escape
that `JSON.stringify` writes: `\u0000` (PGlite: "unsupported Unicode escape sequence") and a lone
UTF-16 surrogate, `\ud800` to `\udfff` (Postgres 18.4, found in the PR #88 review: "Unicode low
surrogate must follow a high surrogate"). `metadata` can hold any text the owner or an edit guest
typed, and settings saves (no top-level `team`) take the same path. So only the stored row is
parsed, after `regexp_replace` turns each such escape into `\ufffd`, and only the four model fields
are taken from it. The rest of the new `metadata` is the patch text as sent, byte for byte.
`JSON.stringify` writes a valid surrogate pair as raw UTF-8, never as escapes, so the pattern only
matches text Postgres would refuse. The regex does not know about escapes: a model field whose text
holds a literal backslash followed by `u0000` comes back as the text `\ufffd`. Only the four model
fields can change this way, and only for that unusual text.

This supersedes the "owner's routine save" loss case accepted in ADR-0012.

## Why

- It is the rule the guest writer already follows, so both sides of a shared session behave the
  same.
- It needs no new client path: a 409 would lock the owner out (see the table).
- It also stops the owner's tab publishing a smaller team it worked out locally. `reconcileSession`
  (`src/library.js`) drops models that are not ready for this user before a send. A model a guest
  added with their own connection is not ready for the owner (`isReady` needs it in the owner's
  own library), so before this ADR the owner's next send removed it from the shared session and
  the guest's replies from it were skipped. This is from reading the code; no test runs it.

## Consequences

- Good: a guest's model change survives the owner's typing, and that model's replies are stored.
- Good: the owner's poll then shows the guest's team, because `keepModels` is false for a session
  the owner did not model-edit.
- Bad, and accepted (still last-writer-wins):
  - Two deliberate model choices at once (owner and guest, or two guests) are last-writer-wins.
    The earlier choice is lost, and replies from a model it added can be skipped.
  - The brief (`context`), `workingDraft`, `proposal` and `decisions` are still sent on every owner
    save and still overwrite a guest's edit made since the owner's last poll. No reply is lost,
    but a guest's edit to the brief or the draft can be. This is older than ADR-0012.
  - "Stop sharing" sets `shared: false` and saves, so that save sends the owner's team. If a guest
    changed it in the last few seconds, the owner's copy wins. No member can post after that.
  - A model change made somewhere that forgets to call `modelsChanged` stays in the owner's tab
    for a shared session, and the next poll puts the stored one back. No reply is lost. Every
    writer of the four fields in `src` was checked for this ADR (see Context).
- Follow-up work:
  - Done in #96: owner turns, versions and guest turns were a separate, older case of the same
    Postgres limit. A turn or version whose text held `\u0000` or a lone surrogate failed the
    `json_array_elements` insert, and the owner's writer retried it forever. `wellFormedJson`
    (`server/database.ts`) now serializes all three inserts (`writeRecord` turns and versions,
    `appendTurns` in `server/sharing.ts`) with a `JSON.stringify` replacer that turns each string
    into `toWellFormed()` with NUL replaced, so those characters are stored as U+FFFD. Valid
    surrogate pairs and every other character are unchanged; it works on string values, not on
    the JSON text, so an escaped backslash before `u0000` stays as typed. Object keys are not
    rewritten: turn and version keys are fixed names in the client, never user text.
    Accepted: the sender's own tab keeps the original character until it reloads; then it shows
    U+FFFD. An editor's draft version (`saveDraft`, `server/sharing.ts`) never failed, because it
    is bound as text, but it stored the escapes; it uses the same helper, so every stored turn and
    version is valid JSON for Postgres. `tests/json-text.test.mjs` covers all four writes and all
    three characters.
  - Amended 2026-12-26 (#115): display names (invite, join, shared turns, and the sign-in name
    used as their fallback) pass through `wellFormedJson` in `server/api.ts`, so NUL is stored as
    U+FFFD instead of failing the insert with a 500. Only `metadata.images` ids in the client's
    format (`imageKey`, `core/images.ts`) reach the `::json` keep list in `writeRecord`; a bad id
    is dropped and the save succeeds. `tests/json-text.test.mjs` covers both.
  - Amended 2026-12-26 (#120): `saveDraft` reads a version's `tag` column from the cleaned body
    (`body::json->>'tag'`), as `writeRecord` already did, so a NUL in a guest's tag is stored as
    U+FFFD instead of failing the draft save with a 500.
  - If guest edits to the brief or draft are lost in practice, apply the same rule to those fields
    or add a real merge.

## Security and UK compliance impact

No new route, field or personal data. The owner's `PUT` is still scoped to the signed-in owner and
checked by revision; the merge only reads the row the same statement updates. It reduces accidental
loss of user content (UK and EU GDPR Art 5(1)(f), "protection against ... accidental loss"), since
a guest's turns are no longer dropped by an owner's unrelated save.

## How we will know it was right

- `tests/owner-team-save.test.mjs` passes, and the reviewer's repro answers `skipped: 0`.
- The `Tandem shared turns: skipped` server log line (ADR-0012) should show no skips from this
  case. If skips still show up, check whether two people chose models at once.
- Revisit if lost brief or draft edits are reported.
