# ADR-0002: OpenRouter connections for every signed-in user

- Status: proposed
- Date: 2026-12-19
- Deciders: owner, builder (agent)
- Issue: #8

## Context

GOAL.md version 1, step 1: let people connect an outside AI account in one click. Tandem already has an OpenRouter OAuth (PKCE) connection, but `developer()` in `src/openrouter.ts` showed it only in the Vite dev server or with `localStorage tandem.dev=1`. Turning it on means Tandem stores a spending-capable OpenRouter API key for any user who connects, not only for developers.

How the key is handled today (unchanged by this decision):

- `/api/oauth/start` returns 503 "Sign-in unavailable." when the server has no `TANDEM_KEY` (`server/api.ts`, `oauth/start` route).
- After consent, the server exchanges the code for a key and seals it with AES-GCM under `TANDEM_KEY`. A fresh 12-byte IV per key; the owner id and account id are bound as additional data, so a sealed value copied to another user or account fails to decrypt (`server/oauth.ts`, `cipher` and `finish`).
- The sealed value lives in `tandem.accounts(owner, id, sealed)`. Every read filters by owner. The key is never sent to the browser.
- Disconnect deletes the row (`DELETE /api/accounts/:id`). A 401 from OpenRouter also deletes it (`unlink` in `server/api.ts`).
- Tandem cannot revoke the key on OpenRouter. That needs an OpenRouter management key, which the user's key is not.

## Options considered

1. **Ungate the existing flow, keep server-side AES-GCM storage under one `TANDEM_KEY`**: no new code on the server. Pros: already built and tested (`tests/accounts.test.mjs`), one secret to manage. Cons: one key protects every user's credential; no rotation yet.
2. **Envelope encryption with AWS KMS (per-key data keys)**: Pros: rotation and audit built in, key material never in app memory at rest. Cons: new infrastructure, IAM work and cost before there is evidence anyone connects. The research verdict was BUILD SMALL TEST (`docs/research/2026-12-19-openrouter-connect.md` on the planner branch).
3. **Keep the key only in the browser**: Pros: Tandem holds no credential. Cons: breaks GOAL.md ("store connections encrypted on the server"), exposes the key to any script on the page, and does not work across devices or for invited collaborators' own replies.
4. **Do nothing**: GOAL.md step 1 is not met.

## Decision

Option 1. Show the Accounts tab, "Connect OpenRouter" and Settings → Model accounts to every signed-in user, and keep storing each user's OpenRouter key sealed with AES-GCM under `TANDEM_KEY`, with no rotation for now.

## Why

- The storage design already meets the GOAL.md rules: encrypted on the server, never shown again, one-click disconnect.
- The point of this step is to learn whether people connect at all. KMS is worth its cost only if they do.
- The consent page on OpenRouter carries a prefilled credit limit and expiry (`server/oauth.ts`, `limit` and `expiration`), so a leaked key has a bounded spend. The values are an open owner decision (issue #10).

## Consequences

- Good: one click, no key copying, no account-name field. Names default to "OpenRouter", "OpenRouter 2", … (`accountName` in `src/openrouter.ts`).
- Bad, and accepted:
  - **Single key, no rotation.** If `TANDEM_KEY` leaks together with a database copy, every stored OpenRouter key can be decrypted. Rotation needs a re-seal job (decrypt with old, encrypt with new) that does not exist yet.
  - **Losing `TANDEM_KEY` breaks every connection.** Stored rows become undecryptable. Users see "Sign in" and must reconnect. No user data other than the credential is lost, and their old keys keep existing on OpenRouter until they delete them there.
  - **Changing `TANDEM_KEY` has the same effect as losing it.** Decrypt fails for every existing row.
- Follow-up work:
  - Owner: confirm `TANDEM_KEY` is set in the production Amplify environment and backed up somewhere other than Amplify (issue #10).
  - Rotation with a re-seal step before launch, or on any suspected leak (spec 0001 §5 trigger; `prelaunch-audit`).
  - Privacy notice naming OpenRouter and model providers as recipients (out of scope here; `prelaunch-audit`).
  - `README.md` still says the Accounts tab needs `tandem.dev`; that file is outside issue #8's file list.

## Security and UK compliance impact

- Attack surface: more users now hold a sealed OpenRouter key in `tandem.accounts`. The blast radius of a database plus `TANDEM_KEY` leak grows from developers to all connected users, bounded per key by the OpenRouter limit and expiry chosen at consent.
- Personal data: one credential per connected user, kept until disconnect or a 401. Prompts, drafts and photos sent to OpenRouter models go to OpenRouter and the model's provider, a new recipient. The UI says so next to the Connect button. Compliance results for UK, EU and US are in the PR for issue #8.
- No new cookies, tracking or local storage. The `tandem.dev` localStorage read is removed.

## How we will know it was right

- Two weeks after release: rows in `tandem.accounts` per active user, and challenges created vs accounts created (both already in the database). Under about 5% of active users connecting means stop at step 1 (research verdict).
- Revisit storage before launch, or at once on any suspected leak of `TANDEM_KEY` or the database.
