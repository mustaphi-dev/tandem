# OpenRouter one-click connection: should we build it, and UI brief

Date: 2026-12-19. Author: planner (agent run). Feeds `docs/specs/0001-openrouter-for-everyone.md`.

## Part 1: should-we-build-this

```
Idea: Show the existing OpenRouter OAuth connection to every signed-in user, not only in development.
Verdict: BUILD SMALL TEST

Strongest case against:
1. No user evidence. There are no interviews, usage data or support tickets saying people
   want to bring their own account. The included Bedrock models already work at no cost
   to the user. People may never leave the free allowance.
2. Storing a spending-capable key makes Tandem a target. OpenRouter reviews are dominated by
   compromised keys and unrecoverable spend (Trustpilot, links below). A leaked Tandem
   database plus TANDEM_KEY would spend users' money. The current flow prefills a $1 limit
   and a 1-day expiry, which is safe but breaks the connection every day.
3. OpenRouter is a second paid account for a non-technical user. They must create an
   OpenRouter account and add credits before most models work (free models are capped at
   50 requests a day for accounts with under 10 credits bought). "Connect in under a
   minute" is only true for people who already have credits.

Untested assumptions:
- Non-technical users already have, or will create, an OpenRouter account.
- One click is the barrier, not the cost of credits.
- The daily key expiry (current default) is acceptable. It almost certainly is not.

Existing options (with links):
- TypingMind, BYOK chat client with an OpenRouter integration: https://www.typingmind.com/apikey
- Zemith, switch models inside one chat, BYOK on paid plans: https://www.zemith.com/en/features/multi-model-ai-chat.md
- MyKey Chat, one chat over your own OpenAI/Claude/Gemini/OpenRouter/Grok keys: https://www.producthunt.com/posts/1147251
- Multi-AI chat client round-up (16 tools): https://geekflare.com/best/top-multi-ai-chat-clients/
- OpenRouter's own "Sign in with OpenRouter" reference flow: https://openrouter.ai/skills/openrouter-oauth

Unique value, if any:
- The others let you switch or compare models. Tandem makes them work as a team in one
  session with roles, turn modes and one synthesised, versioned draft, and lets invited
  people bring their own models. Connecting an account is only a means to that.

If BUILD SMALL TEST, the one feature and how to test it:
- Ungate the existing flow (code already exists, tested in tests/accounts.test.mjs).
  Measure for two weeks: rows in tandem.accounts per active user, and how many
  oauth/start calls end in a stored account (challenges created vs accounts created).
  Both are already in the database. No new tracking.

What would change this verdict:
- Fewer than ~5% of active users connecting in two weeks: stop at step 1, do not build
  step 2 (Grok/ChatGPT sign-in).
- A security finding on key storage (no TANDEM_KEY backup, no rotation): fix before launch.
```

Compliance areas this touches (UK, EU, US; from the compliance skills' triggers):
personal data (a credential tied to a person), user content (prompts and drafts go to
OpenRouter and on to the model provider, a new recipient), and external services. Tandem
has no privacy notice page today (`grep -ri privacy src/` finds only a login greeting
prop and a heuristic in `src/workspace.js`). The builder must run `uk-compliance`,
`eu-compliance` and `us-compliance`.

## Part 2: ui-research brief

Limits of this research: I could not sign in to the products below or view their
screens. Findings come from vendor docs and public review pages only. A human pass with
real screenshots would make this stronger.

### What we are designing

The "connect an outside AI account" step in Integrations, for a non-technical user, using
OpenRouter OAuth (PKCE).

### Comparison set (and why each)

- OpenRouter's own Sign in with OpenRouter reference (the provider's intended UX).
- TypingMind (most-cited BYOK chat client, has an OpenRouter integration).
- Zemith (model switching in one chat, BYOK on paid plans).
- MyKey Chat (one chat over many providers' keys, incl. OpenRouter and Grok).
- 9xChat (paste-a-key per model in a settings panel), via the Geekflare round-up.
- Wildcard: GitHub/Google "Sign in with" buttons (the pattern non-technical users know).

### Patterns everyone uses (users will expect these)

- A single button labelled with the provider: "Sign in with OpenRouter"
  (https://openrouter.ai/skills/openrouter-oauth).
- A loading state while the key is exchanged ("Show a loading indicator while the key
  exchange is in progress", same source).
- Keys pasted under a settings panel is the common fallback (9xChat, TypingMind).
  GOAL.md already puts that under "Advanced" in step 3.

### Best execution seen

OpenRouter's consent page lets the user change the prefilled credit limit and expiry
before approving; defaults are no limit and no expiry
(https://openrouter.ai/docs/guides/overview/auth/oauth). That puts the spending decision
on OpenRouter's page, where the user's balance is, instead of in Tandem.

### Common complaints (theme, count, example links)

From 1-2 star reviews at https://www.trustpilot.com/review/openrouter.ai (Trustpilot does
not verify claims), read 2026-12-19:

- Compromised key or account, money spent, no refund: 5 (reviews dated 2025-12-22,
  2026-07-27, 2026-10-27, 2026-11-01 x2).
- Credits disappeared or expired: 4 (2026-01-13, 2026-10-04, 2026-10-21, 2026-11-01).
- Billing or payment setup failing: 2 (2026-11-12, 2026-11-28).
- Key limit vs account balance is confusing: the 402 error means either; OpenRouter's
  docs tell you to check `limit_remaining` on the key
  (https://openrouter.ai/docs/api/reference/limits).

### What we will do

- Copy: one button, "Connect OpenRouter", with the provider logo (already in
  `src/marks.ts`); a waiting state with Cancel (already exists).
- Improve: no "account name" field before connecting (today it is required). Name it
  "OpenRouter" and let people rename later if they connect a second one.
- Improve: say in plain words, next to the button, that prompts to these models go to
  OpenRouter and the model's provider, and that usage is billed by OpenRouter.
- Improve: after connecting, show what the connection can do: how many models, how many
  read photos, the key's spending limit left and its expiry.
- Improve: on disconnect, say that Tandem deleted its copy and that the key still exists
  at OpenRouter until deleted there (Tandem cannot revoke it: deleting a key needs an
  OpenRouter management key, which the user's key is not). Link to openrouter.ai/keys.
- Avoid: a 1-day prefilled expiry. It silently breaks the connection daily.
- Avoid: showing the key, ever (GOAL.md rule; already true).

### Open questions for the owner

- What limit and expiry should Tandem prefill on OpenRouter's consent page? (See the
  owner-decision issue.)
- Is `TANDEM_KEY` set and backed up in the production Amplify environment?
