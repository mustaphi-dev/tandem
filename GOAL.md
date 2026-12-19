# Goal

> Human owned. Agents read this file and never edit it.
> Agreed in a kick-off grilling session with the owner on 2026-12-19.

## What we are building

Tandem lets people connect the AI accounts they already use (OpenRouter, Grok, ChatGPT, Claude, DeepSeek and others) and have those models work together in one shared session: same context, same files, one synthesis. Other people can be invited into a session.

First users are non-technical people. Developer features come later.

## Where we are now

The app already exists. It has sessions with roles and turn modes, synthesis into a versioned Markdown draft with tracked changes, invite links, and included free models on Amazon Bedrock with a daily allowance. An OpenRouter OAuth connection exists but is only visible in development. See `README.md`.

## Current goal: version 1

Let people bring their own AI accounts to the existing workspace.

Build order:

1. Turn on the OpenRouter one-click connection for everyone. It covers most providers in one step.
2. Add sign-in with other big providers where they allow third-party apps to use a subscription. As of 2026-12-19: Grok (SuperGrok or X Premium) allows it; ChatGPT plan usage needs OpenAI to accept Tandem as a partner (owner to apply); Claude subscriptions are not allowed in third-party apps, so Claude comes through OpenRouter or an API key.
3. Let users paste an API key, under an "Advanced" option.

Rules:

- Keep the included free models with a small daily allowance, so people can try Tandem before connecting anything.
- Store connections encrypted on the server. Never show a key or token again after connecting. One-click disconnect. Show what each connection can do.
- People invited to a session use their own connections or their own free allowance. Never the owner's.

## Stop criteria

Version 1 is done when all of these are true:

- [ ] A non-technical user can connect an outside AI account in under a minute without copying a key.
- [ ] Models from two different providers work in the same session and produce a synthesis.
- [ ] An invited person can join a session and use their own models.
- [ ] `prelaunch-audit` has no open failures for the UK, EU and US (fixed, or accepted by the owner in writing).

## Out of scope for version 1

- Real agents that use tools (for example through A2A or MCP)
- Local models
- Developer features
- Mobile apps
- Paid plans for Tandem itself

## Constraints

- Stack: keep the current stack (React, Vite, Hono, Postgres with Drizzle, Amazon Bedrock, AWS Amplify Gen 3). Changes need an ADR.
- Hosting: AWS Amplify Gen 3.
- Users are in: UK, EU, US
  <!-- One or more of: UK, EU, US. Agents run uk-compliance, eu-compliance and us-compliance for each one listed. The product is open to anyone; these three are checked. -->
- Budget: included models are capped by `TANDEM_DAILY_TOKENS` per person and `TANDEM_GLOBAL_DAILY_TOKENS` overall.

## Owner decisions still open

- Apply to OpenAI for Sign in with ChatGPT plan usage.
- Confirm Grok sign-in is allowed for a hosted web app like Tandem (xAI decides eligibility).
