# ADR-0071: Connect OpenAI, Anthropic, Google or xAI with an API key

- Status: accepted
- Date: 2027-01-02
- Deciders: owner (asked for more ways to connect than OpenRouter), builder (Claude Code)
- Issue: #348

## Context

The only way to use Claude, GPT, Gemini or Grok was an OpenRouter account. The owner wants people to use the accounts they already have. `GOAL.md` plans sign-in with a subscription where a company allows it, and API keys after that. What the companies allowed on 2027-01-02:

- **OpenAI** has Sign in with ChatGPT, which can use a person's plan. For paid or remotely hosted apps it is [offered to selected partners](https://developers.openai.com/siwc/request-client-id), who join through a form.
- **Anthropic** [does not permit](https://code.claude.com/docs/en/legal-and-compliance) other apps to offer Claude.ai sign-in or use a person's plan. Apps use API keys.
- **Google** [calls it a violation](https://geminicli.com/docs/resources/tos-privacy/) when other software uses the Gemini CLI sign-in. Apps use API keys.
- **xAI** lets some tools use SuperGrok or X Premium. We found no official page on how a hosted app gets access.

## Options considered

1. **Paste an API key.** All four allow it. Most people with only a subscription don't have one.
2. **Reuse the sign-in of a company's own tool.** Some tools do. It breaks the terms above and can get a person's account closed.
3. **Wait for partner access.** Nothing changes until someone else decides.
4. **Do nothing.** OpenRouter stays the only way.

## Decision

Option 1, below OpenRouter on the Accounts page, and say there that a subscription is not used. Apply for OpenAI's partner access beside it.

- The account's ID starts with the company, such as `openai-…` (`core/providers.ts`). The server reads the company from it, so a key can only go to the company it was given for. There is no migration.
- A key is tried against the company's list of models before it is stored, and sealed like OpenRouter's (ADR-0029).
- All four take OpenAI's chat format, so they share one route and no package is added.

## Consequences

- Good: four more ways in, without OpenRouter between the person and the company.
- Bad, and accepted: these models don't search the web or make pictures in Tandem, and we cannot show what a key has left.
- xAI calls this format deprecated, and Anthropic says its version is meant for testing. Move one to its own API when it stops working or a feature needs it.
- OpenAI's list doesn't say what a model can do, so that is read from its name. A new kind of name needs a change in `server/providers.ts`.
- Not tried with a real key. All four companies' real services refuse a wrong one the way `server/providers.ts` expects. Google's list of models takes the key only in `x-goog-api-key`, and its chat only as a bearer.

## Security and compliance impact

One more kind of encrypted credential, under the same `TANDEM_KEY` and with the same weakness: whoever has that key and the database can read them all. These keys may have no spending limit, so the form asks people to set one. Keys are never logged, sent back or kept in the browser. What a company answers to an error is not shown, because it can repeat part of the key. The privacy notice names the four companies.

## How we will know it was right

People connect a key without help. Revisit when OpenAI or xAI accepts Tandem for subscription sign-in.

## Update, 2027-01-02: start from the AI (#350)

People come for Claude, not for an account. So Explore lists AIs, and each one's page shows the ways to connect it that are left: OpenRouter first, then the company's API key where there is one. That replaces "below OpenRouter on the Accounts page" above. Accounts is for managing and disconnecting.

- One OpenRouter account counts for every AI it offers, so nobody is asked to connect it twice. An account that is signed out is used again instead of adding another.
- Only ways that work today are shown. A subscription or a local model would be one more choice on the same page.
- Nothing changes in how keys are checked, sent or stored.
