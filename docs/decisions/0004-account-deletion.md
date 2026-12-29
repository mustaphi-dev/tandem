# ADR-0004: Account deletion deletes data first, then the sign-in user, with no grace period

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (choices A1, B1 and C in #23), builder (implementation, #24)
- Issue: #24

## Context

People need to be able to delete their account from inside the app (#19 Q7). UK and EU GDPR give them a right to erasure "without undue delay", and the ICO expects an answer within one month ([ICO, right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/), read 2026-12-19). The privacy notice (#20) has to say how.

A user's data is in two places:

- **The `tandem` schema** (`migrations/`). Nine tables have an `owner` column: `sessions`, `turns`, `versions`, `draft_images`, `accounts`, `challenges`, `usage`, `invites` and `members`. `members` also has a `member` column for the user's places in other people's sessions. None of these tables has a foreign key, so nothing cascades.
- **The Amplify auth service** (BetterAuth). It holds the sign-in user, their sessions and their credentials. Its user id is the JWT `sub`, which Tandem stores as `owner` (`server/identity.ts`).

There is also a third place. When someone writes in another person's shared session, their turn is stored under the session owner's `owner` and carries their name and id in the JSON body as `by` and `byId` (`server/sharing.ts:228`).

The owner decided the following in #23:

- **A1:** the sessions the user owns are deleted, including shared ones, with everyone's turns in them.
- **B1:** the user's turns in other people's sessions are kept, and the author becomes "Former member".
- **C:** the delete is a hard delete with no undo. The typed confirmation lives in the route (#25).

## Options considered

1. **Hard delete, data first, then the auth user (chosen).** One database transaction removes every row. The auth user is deleted after it, through `createServerAdmin().deleteUser` from `@aws-amplifygen3/auth-js/server`.
   - Pros: matches C. If the auth step fails, the user can still sign in and retry from the same button. The worst state is an empty account that still exists, never data whose owner can no longer sign in to delete it.
   - Cons: two systems, so the operation can stop between them.
2. **Auth user first, then data.**
   - Pros: sign-in stops at once.
   - Cons: if the data step then fails, the rows are orphaned under a `sub` that can never sign in again. Only an operator could clean them up. Rejected.
3. **Grace period: soft delete now, purge in 30 days.**
   - Pros: an accidental delete can be undone.
   - Cons: the owner chose no undo (C). It also needs a `deleted_at` column, a scheduler and a filter on every query.
4. **Do nothing.** Users cannot use their right to erasure, and #20 cannot describe it.

## Decision

`server/deletion.ts` exports `deleteAccount(db, owner, admin)`. It runs one `db.atomic` transaction that:

- deletes every row with `owner = user` from the nine tables;
- deletes `members` rows with `member = user`;
- in every remaining turn whose `byId` is the user, sets `by` to `"Former member"` and `byId` to `"former-member"`.

It then calls `admin.deleteUser({ userId })`. It returns `'deleted'` or `'auth_failed'`, and throws if the data step fails, in which case nothing has changed.

## Why

- **Order and retries.** Every statement is a delete, or an update whose `WHERE` no longer matches once it has run. Running the function again is therefore a no-op on the data. The module counts an auth user that is already gone as `deleted`, and it recognises that case only by status 404 together with code `USER_NOT_FOUND`. In BetterAuth 1.7.7, `/admin/remove-user` throws `APIError.from("NOT_FOUND", BASE_ERROR_CODES.USER_NOT_FOUND)` for an unknown user (`node_modules/@aws-amplifygen3/auth-js/node_modules/better-auth/dist/plugins/admin/routes.mjs:780`). That call sends the body `{ code: "USER_NOT_FOUND" }` (`node_modules/@better-auth/core/dist/error/index.mjs:19`). auth-js copies `parsed.code` and the HTTP status into the `AuthError` (`dist/server.mjs:382-384`). Any other 404, such as a wrong path or a proxy, is `auth_failed`. Counting it as deleted would leave a sign-in user behind while the app reports success. A retry after any partial failure therefore finishes the job. #29's retention sweep can call the same function per user, and a failure for one user leaves only that user to retry.
- **`'auth_failed'` is a separate result** so the route (#25) can tell the user their data is gone and ask them to try again, rather than report a success that left a sign-in behind. Thrown errors from the admin client, such as a network failure, map to the same result.
- **`byId` becomes `"former-member"`, not empty.** The client shows a turn under its `by` name only when `byId` is set and is not the reader's own id (`src/components/Transcript.tsx:38`, `:278`). An empty `byId` would make the message look like the session owner's own. `"former-member"` cannot collide with a real `sub`.
- **`admin` is passed in** so the tests use a fake and never call AWS. `authAdmin()` builds the real client from `AMPLIFY_BACKEND_URL + '/auth'`, and is the default.

## The auth admin permission (not verified)

Admin calls are SigV4-signed. The backend treats a caller as `service_role` when the caller's AWS account owns the backend and the caller holds `amplifygen3:Connect` (`node_modules/@aws-amplifygen3/auth-js/dist/server.d.mts`, `ServerAdminOptions.awsCredentialsProvider`). With no provider given, the client signs with the Node default credential chain.

`server/postgres.ts` already reaches the database through `@aws-amplifygen3/db-js`, which also signs with the default chain. Its principal needs `signin:CreateOAuth2Token` and `amplifygen3:Connect` on the branch (`node_modules/@aws-amplifygen3/db-js/dist/index.d.mts`, `awsCredentialsProvider`). The compute role that serves `/api` therefore already holds `amplifygen3:Connect`, so it very likely also covers auth admin.

I could not verify this. I don't know whether that grant is scoped in a way that excludes the auth admin routes, and I did not call a deployed backend. To check, deploy a preview and call `authAdmin().getUser({ id: <a test user> })` from the server. A `403` or a `signing_failed` error means the role needs the permission. Until someone checks, every deletion in production could return `auth_failed`. That result is safe, because the data is gone and the user can retry, but it is not done.

## The token window (closed by ADR-0007 once #25 ships)

`server/identity.ts` verifies the JWT locally against the JWKS and does not ask the auth service whether the session still exists. Deleting the auth user stops new tokens from being minted. It does not invalidate one that has already been issued. A tab that already holds a token can keep calling `/api` until that token expires, and can write new rows for the deleted `owner`, for example through `PUT /api/records/:id`, a turn in a shared session (`appendTurns`), usage, or an OpenRouter challenge.

- **The ceiling is 15 minutes.** BetterAuth's JWT plugin defaults to `expirationTime: "15m"` (`better-auth/dist/plugins/jwt/sign.mjs:81`). The client caches the token for 12 minutes and sets the `tandem_token` cookie with `Max-Age=900` (`src/account.ts:40-44`). The deployed backend's JWT setting has not been checked.
- **What can be left behind.** Rows written in that window sit under a `sub` that can never sign in again. A turn written in someone else's session in that window keeps the user's name.
- **A smaller race of the same kind.** A collaborator's `appendTurns` can run while the delete transaction is still open, because its `exists` check does not lock the session row. It can then leave a turn under the deleted `owner` with no session around it. No one can read that turn. Calling `deleteAccount` again removes it.
- **Closed by [ADR-0007](0007-deletion-tombstone.md) once #25 ships.** The tombstone from #34 is merged (#35): the `/api` middleware refuses any owner in `tandem.deleted_users` for 24 hours (`server/api.ts:73`). Until #25 ships, nothing in the app calls `markDeleted`, so a deleted user's still-valid access token is refused only if a tombstone was written for them; otherwise the window above stays open. #25's route calls `markDeleted` before `deleteAccount`, and adds `DELETE /api/account` as the one route the middleware exempts (ADR-0007). `deleteAccount` never deletes `deleted_users`, because that row must outlive the data. `tests/account-deletion.test.mjs` checks this.

## Consequences

- Good: one call deletes everything Tandem stores for a person, safely retried, tested against every table that has an `owner` column.
- Bad, and accepted:
  - Invited people lose the user's shared sessions (A1). #25's dialog warns them.
  - A user's message text stays in others' sessions (B1). If that text names them, it is still their personal data.
  - Model replies in those sessions may address them by first name (`person` in `src/store.ts:605`), and those replies are not rewritten.
  - The B1 update parses every turn's JSON on each deletion (marked `ponytail:` in the code). That is fine at today's size. Add an indexed author column if deletion gets slow.
- Follow-up work:
  - #25: the route, the typed confirmation, and clearing the browser (`tandem_token` cookie, `sessionStorage`, auth session).
  - Whichever of #24 and #28 merges second adds `tandem.last_visit` to `deleteAccount`. The test that seeds every table fails until it does.
  - Verify the auth admin permission on a preview.

## Security and UK compliance impact

- **Attack surface.** The module adds a server-only path that deletes a user and uses `service_role`. It takes `owner` from the caller, so the route (#25) must pass the verified JWT `sub` and nothing from the request body. It throws on an empty `owner`, which is what `identify` returns for anonymous requests (`server/identity.ts`), so nothing runs `delete ... where owner=''`.
- **Logs.** The module logs only the auth error's status and code, never the user id, matching `server/runtime.ts`.
- **User rights.** This implements the right to erasure (UK GDPR and EU GDPR Art 17) for the database and the sign-in user.
- **Not covered:**
  - database backups (how long Amplify keeps them is unknown);
  - keys at OpenRouter, which Tandem cannot revoke;
  - the token window above, until #25 ships;
  - the collaborator `appendTurns` race above, which the tombstone does not stop because the collaborator is not deleted. Calling `deleteAccount` again removes the orphan turn.

## How we will know it was right

- `tests/account-deletion.test.mjs` seeds every `tandem` table that has an `owner` column, read from `information_schema`, except the `deleted_users` tombstone. It fails if a table is added and not deleted, and fails if `deleteAccount` deletes the tombstone.
- In production, count `auth_failed` log lines. Any at all means the permission or the backend needs a look.
- Revisit this ADR if a table gets foreign keys, if JWT verification moves to the auth service, or if the owner wants a grace period.

## Amendment, 2026-12-28 (#195): the route and the button

- `DELETE /api/account` needs the typed words `delete my account`. It marks the account deleted (ADR-0007), then calls `deleteAccount`. It is the one route a deleted account's open sign-in may still call, so a failed deletion can be tried again. It only deletes.
- Calls to the sign-in service stop after 10 seconds and count as `auth_failed`.
- There is no scheduled job yet (#30). So each deletion also erases day-old deletion marks and deletion records past 12 months.
- The 3-month inactivity rule (#28 to #30) is not built, so the privacy notice does not promise it.

## Amendment, 2026-12-29 (#262): a save that is running during the deletion

A message, a join or a file delete that was running during the deletion could leave the person's name and ID behind, or write them back. The data step now first locks every session that the person owns, is a member of, or has messages in. Saves and file deletes lock their session too, so one that is running ends first, and one that comes later finds the person gone. A join checks the deletion mark (ADR-0007) in the statement that stores it.

- Leaving a session, removing someone and stopping sharing lock the session first too. Otherwise a message that is being stored could be missed: the person is no longer a member, and the message is not visible yet.
- A file delete writes a message only if it is still the one it read.
- While the data step runs, saves in those sessions wait for it, and each waiting save holds one of the server's 5 database connections (`server/postgres.ts`). The review measured this with 100,000 messages and five people saving at once: a save in another session took 495 ms instead of 3 ms. Fine at today's size.
- Accepted: a join whose statement starts in the same instant as the deletion mark can still store one row, as ADR-0007 says for other writes.

## Amendment, 2026-12-29 (#264): public pages and invite links

Publishing read the messages first and stored the page later, so it could put back the name of someone whose account went in between. It now locks the session and stores the page only if the messages on it are still the ones it read. If not, it reads them again, three times at most. A new invite link also takes a lock on its session. So a page or link of a deleted owner is not stored after the deletion.

- A message that arrives in between does not matter: it is not on the page until the owner updates it.
- Accepted: publishing can fail if messages on the page change three times in a row. The owner can try again.
- When a session's page is published, saves in that session wait while the messages are compared. The review measured this locally with messages of 2,000 characters: publishing 5,000 messages took 74 ms instead of 48 ms and held the session for 40 ms, and 20,000 took 302 ms instead of 187 ms and held it for 161 ms. Fine at today's size.
