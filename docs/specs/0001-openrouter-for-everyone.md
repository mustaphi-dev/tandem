# Spec 0001: OpenRouter one-click connection for everyone

Status: draft, 2026-12-19, planner. GOAL.md version 1, build order step 1.
Research and verdict: `docs/research/2026-12-19-openrouter-connect.md` (BUILD SMALL TEST).

## 1. Problem and scope

- **Problem:** Tandem can connect a person's OpenRouter account, but only in development
  (`developer()` in `src/openrouter.ts:12`). Everyone else is stuck with the included models.
- **Who:** a non-technical person who already uses an AI chat app and has, or will make,
  an OpenRouter account.
- **Done when:**
  - In a deployed build, a signed-in user with an OpenRouter account goes from
    Integrations to a connected account in under a minute, without copying a key and
    without typing an account name.
  - The connected account shows what it can do: number of models, number that read
    photos, spending limit left and expiry of the key.
  - Disconnect is one click and says what it did and did not do.
  - The included models and their daily allowance are unchanged.
- **Out of scope:** Grok and ChatGPT sign-in (step 2), pasting an API key (step 3), a full
  privacy notice page (prelaunch-audit), key rotation for `TANDEM_KEY`.

## 2. User flows

Connect (from Integrations, or from a saved model that says "Sign in"):

1. User opens Integrations → Accounts (tab now visible to everyone), or Settings →
   Model accounts → Connect.
2. Clicks "Connect OpenRouter". A popup opens on openrouter.ai; the tab shows
   "Waiting for OpenRouter…" with Cancel.
3. On OpenRouter, the user signs in, checks the prefilled limit and expiry, approves.
   -> success: popup closes, account "OpenRouter" (or "OpenRouter 2", …) appears with
      its models; Explore switches to that account's models; toast "Connected OpenRouter".
   -> denied, expired (5 min) or exchange failed: popup closes, inline error
      "Could not sign in. Try again." Nothing stored.
   -> popup blocked: inline error "Allow pop-ups to sign in." (exists today).
   -> server has no `TANDEM_KEY`: `/api/oauth/start` returns 503; inline error
      "Sign-in unavailable." (exists today).
   -> Cancel: popup closes, no change.

Disconnect:

1. Accounts tab → Disconnect on the account.
2. Tandem deletes its encrypted copy. Message: "Disconnected. The key still exists on
   OpenRouter until you delete it there." with a link to https://openrouter.ai/keys.
3. Saved models on that account show "Sign in" (exists today).

Key stops working (expired, revoked, out of credit):

- 401 from OpenRouter: the server deletes the stored key (`server/api.ts`, `unlink` on
  401) and the model shows "Sign in". 402: "Check your OpenRouter balance and key limit."

```mermaid
flowchart LR
  A[Integrations / Settings] --> B[Connect OpenRouter]
  B --> C{OpenRouter consent}
  C -- approve --> D[Connected: models, limit, expiry]
  C -- deny/expire/fail --> E[Error, retry]
  B -- cancel --> A
  D --> F[Disconnect] --> G[Copy deleted, link to openrouter.ai/keys]
```

## 3. Screens and states

| Screen | Empty | Loading | Error | Success | Permissions |
|---|---|---|---|---|---|
| Accounts tab | "No accounts yet" + Connect button + one line on what is sent where | "Waiting for OpenRouter…" + Cancel | inline `role="alert"` message, button enabled again | account rows with capability line | signed-in user, own accounts only |
| Account row | n/a | "Checking…" while the capability call runs | "Couldn't load limits" (models still usable) | "N models · M read photos · $X of $Y left · expires D" or "no limit" / "no expiry" | owner of the account |
| Settings → Model accounts | "Connect" | n/a | n/a | "N connected · Manage" | signed-in user |

## 4. Edge cases

- Double click on Connect: `authorize` already returns if `pending`.
- Two OpenRouter accounts: default names "OpenRouter", "OpenRouter 2". Names stay unique
  (existing check in `Integrations.tsx`).
- Callback in another tab after sign-out: challenge is bound to owner and single-use
  (`server/oauth.ts`, tested in `tests/accounts.test.mjs`).
- Key with no limit or no expiry: OpenRouter returns null; show "no limit" / "no expiry".
- Invited collaborator: their reply requests load keys scoped to their own user id
  (`server/api.ts:333`, `loadKey(db, owner, …)` where `owner` is the requester), so they
  cannot use the session owner's account. Keep it that way; add no shared-account path.

## 5. Data and API

System-design problems in play:
- 5 Reliability: OpenRouter outages and slow responses. Day-one: timeouts already on every
  outbound call (20s models, 120s completions); use 10s for the new key-info call.
- 8 Tenancy: every account row is keyed by `(owner, id)`; every query filters by owner.
- Not in play: heavy reads/writes, real-time, background jobs, search.

Deferred, with trigger: caching key info (trigger: OpenRouter 429s on `/api/v1/key`).
Rotating `TANDEM_KEY` (trigger: suspected leak, or before launch per prelaunch-audit).

Data: no new tables. `tandem.accounts(owner, id, sealed)` holds the AES-GCM-sealed key
(existing). Personal data: an OpenRouter API key per user, kept until disconnect or a 401.

New endpoint:
- `GET /api/accounts/:id/limits` → `{ limit, limitRemaining, usage, expiresAt, isFreeTier }`
  read from OpenRouter `GET https://openrouter.ai/api/v1/key`
  (https://openrouter.ai/docs/api/reference/limits). Never returns the key. 401 from
  OpenRouter → same unlink behaviour as replies. Unknown fields dropped.

OAuth prefill (`server/oauth.ts` `authorization`): today `limit=1`, `expiration=1-day`.
New values wait for the owner (see open questions). Valid `expiration` values per
OpenRouter docs: `1-hour, 1-day, 7-days, 30-days, 90-days, 180-days, 1-year, never`.

## 6. Acceptance criteria

```
Given a production build (import.meta.env.DEV false, no tandem.dev in localStorage)
When a signed-in user opens Integrations
Then the Accounts tab and "Connect OpenRouter" are visible

Given no accounts
When the user clicks "Connect OpenRouter" and approves on OpenRouter
Then an account named "OpenRouter" is stored and no name field was shown

Given an account named "OpenRouter" exists
When the user connects a second one
Then it is named "OpenRouter 2"

Given a connected account
When GET /api/accounts/:id/limits is called by its owner
Then it returns limit, limitRemaining, usage, expiresAt, isFreeTier and no key
And another user gets 404 for the same id

Given a connected account
When the user clicks Disconnect
Then the row disappears and the message links to https://openrouter.ai/keys
```

## 7. Risks and decisions

- Risk flags: auth (OAuth), personal data (stored credential), user content (prompts to a
  new recipient), external service. ADR required: "OpenRouter connections for all users"
  (storage, `TANDEM_KEY` handling, no rotation yet). Compliance runs: UK, EU, US.
- Owner decisions (issue opened): prefilled limit and expiry; confirm `TANDEM_KEY` is set
  and backed up in production (losing it makes every stored key unreadable).
