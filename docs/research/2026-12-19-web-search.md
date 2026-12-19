# Web search that works: should we build it, options, and UI brief

Date: 2026-12-19. Author: planner (agent run). Feeds `docs/specs/0003-live-web-search.md`.

## What happened

The owner turned on Search and asked "what are the most trending ADEs out there for
developers?" with GPT-OSS 120B, DeepSeek V3.2 and Mistral Large 3. Every reply showed the
same four links: "Call of Duty: Modern Warfare 3", "Grand Theft Auto: San Andreas",
"Dating", "Jersey City, New Jersey".

Reproduced on 2026-12-19 with the exact request `server/search.ts` sends:

```
$ curl -s 'https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=4&srsearch=what%20are%20the%20most%20trending%20ADEs%20out%20there%20for%20developers%3F'
- Call of Duty: Modern Warfare 3
- Grand Theft Auto: San Andreas
- Dating
- Jersey City, New Jersey
```

Even with stop words removed (`trending ADEs developers`) Wikipedia returns GTA, Call of
Duty, "List of sundown towns" and "Blade Runner (franchise)". Wikipedia full-text search
matches words in article bodies ("developers", "trends", "out"). It has no article on a
term coined in the last year. So the problem has two parts:

1. **Bug:** Tandem shows links that have nothing to do with the question
   (`core/search.ts` `searchQuery` keeps the first 12 words; nothing checks relevance;
   `wikiResults` accepts whatever comes back).
2. **Gap:** the owner expected live web search. Tandem has only Wikipedia
   (`server/search.ts`, `safeSources` allows only `en.wikipedia.org/wiki/`). The button
   title says so (`src/components/Composer.tsx:486`), but nobody reads a tooltip.

## Part 1: should-we-build-this

```
Idea: When Search is on, every model in the session gets current results from the live web,
with no setup from the user, and the links shown are the ones the answer used.
Verdict: BUILD SMALL TEST

Strongest case against:
1. It is not in GOAL.md version 1. Version 1 is "bring your own AI accounts". Search is
   an existing feature that is broken, so fixing the bug is in scope; adding a paid search
   service is a new cost line and a new data flow during a version focused on something else.
2. It costs Tandem money on every search, for every user, including people on the free
   allowance. The other features cost Tandem nothing extra or are capped by
   TANDEM_DAILY_TOKENS. Without a cap, one script can run up a bill.
3. It sends the user's question to another service. That is a new recipient of personal
   data (UK/EU area A), and the privacy notice (#20, PR #27) is not finished yet.
4. Models that can search by themselves (OpenRouter :online, Bedrock Web Search on GPT-5.4+)
   may make Tandem's own search redundant for people who connect those accounts.

Untested assumptions:
- Non-technical users turn Search on and want links. Only one report (the owner's).
- One shared set of results for all models is good enough. Each model searching for itself
  may give better answers.
- The free AWS allowance (5,000 queries a month) covers early use.

Existing options (with links):
- ChatGPT search: automatic or from the + menu; inline citations and a Sources panel.
  https://help.openai.com/en/articles/9237897-chatgpt-search
- Claude web search: + menu toggle (or automatic in the new experience); every answer cites.
  https://support.claude.com/en/articles/10684626-enabling-and-using-web-search
- Perplexity: search-first answers with a Sources list per answer.
  https://www.perplexity.ai/help-center/en/articles/10354769-what-is-a-thread
- OpenRouter: `:online` models or the `web` plugin, paid from the user's OpenRouter credits.
  https://openrouter.ai/docs/guides/features/web-search

Unique value, if any:
- None in search itself. The value is that all the models in one Tandem session reason over
  the same current sources, so the synthesis can compare them. That needs one shared search,
  not one per model.

If BUILD SMALL TEST, the one feature and how to test it:
- First, a free fix: stop showing irrelevant Wikipedia links (separate small issue).
- Then one server-side search call per message from a Tandem-held AWS service, counted
  against the existing included daily allowance. Measure for two weeks with data the app
  already has: how many sessions have `web` on and how many user turns carry `sources`.

What would change this verdict:
- The owner does not want Tandem to pay for search: then only the quick fix, plus
  OpenRouter `:online` for people with their own accounts (option B below).
- Under ~5% of active sessions use Search after two weeks: stop there.
```

Compliance areas (UK, EU, US) that apply to the build: A data protection (the question goes
to a search service), I accessibility (button and chips), K / AI (answers grounded on
third-party content; prompt injection through snippets). Region notes are in the build issue.

## Part 2: the options, from current primary docs (fetched 2026-12-19)

"Who pays" means whose bill. "Setup for the user" means anything beyond pressing Search.

| # | Option | Works for the included models? | Works for OpenRouter models? | Setup for the user | Who pays, how much | Where the question goes |
|---|---|---|---|---|---|---|
| A | **AWS AgentCore Web Search API** (`InvokeWebSearch`), called by Tandem's server, results given to every model as today | Yes (results go in the prompt) | Yes | None | Tandem. First 5,000 queries a month free, then **$7.00 per 1,000** | AWS only, same account as Bedrock. "Customer queries are not sent to a third-party search engine or routed outside AWS." |
| B | **OpenRouter web search** (`:online` suffix, `web` plugin, or `openrouter:web_search` server tool) | No | Yes | Must have connected OpenRouter (#8 not merged yet) and have credits | The user's own OpenRouter credits. Exa: **$0.007 per request** (up to 10 results); Parallel $0.001 to $0.005; Perplexity $0.005; native search passed through from the provider. Per model, so 3 models = 3 searches | OpenRouter, then Exa or the model provider |
| C1 | **Bedrock Web Search** (built-in tool, Responses API) | Only GPT-5.4 and later, and Amazon Ergo-1.0. **Not** GPT-OSS 120B, DeepSeek V3.2 or Mistral Large 3 | No | None | Tandem. **$12 per 1,000 tool calls** in us-east-1 (AWS price list) | AWS only with `external_web_access: false` |
| C2 | **Amazon Nova Web Grounding** (`nova_grounding` system tool) | Only Nova models (Nova 2 Lite is in our catalogue) | No | None | Tandem. **$30 per 1,000 requests** for Nova 2 Lite in us-east-1 (AWS price list) | AWS only: "Your data never leaves AWS infrastructure." |
| D1 | **Brave Search API**, Tandem's key | Yes | Yes | None | Tandem. **$5 per 1,000** requests, $5 free credit a month. Storing results "Yes, with a custom plan" | Brave (new processor) |
| D2 | **Exa**, Tandem's key | Yes | Yes | None | Tandem. **$4 per 1,000** (lite), $7 (auto/fast); $10 free credit a month. Zero data retention only on the Growth plan | Exa (new processor) |
| D3 | **Tavily**, Tandem's key | Yes | Yes | None | Tandem. 1,000 free credits a month, then **$0.008 per credit**; basic search 1 credit, advanced 2 | Tavily (new processor) |
| E | **Keyless** | | | | | |
| E1 | Wikipedia (today), with the quick fix | Yes | Yes | None | Free | Wikimedia |
| E2 | DuckDuckGo Instant Answer API | Not a web results API (returns instant answers only); see note | | | Free | DuckDuckGo |
| E3 | Scraping a search engine's result pages | Breaks the engines' terms; blocked by bot checks; not considered | | | | |

Sources:
- A: https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/web-search-api.html,
  https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/web-search-api-reference.html,
  https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/web-search-api-get-started.html,
  https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-target-connector-web-search-tool.html
  (privacy quote), https://aws.amazon.com/bedrock/agentcore/pricing/ ("$7.00 per 1,000
  queries", "First 5,000 queries free monthly").
- B: https://openrouter.ai/docs/guides/features/web-search,
  https://openrouter.ai/docs/guides/features/server-tools/web-search
- C1: https://docs.aws.amazon.com/bedrock/latest/userguide/web-search.md (supported models,
  data retention: "Web Search does not persist your prompt").
- C2: https://docs.aws.amazon.com/nova/latest/nova2-userguide/web-grounding.html
- C1 and C2 prices: the Bedrock pricing page (https://aws.amazon.com/bedrock/pricing/) loads
  prices from AWS's public price file
  `https://b0.p.awsstatic.com/pricing/2.0/meteredUnitMaps/bedrock/USD/current/bedrock.json`.
  US East (N. Virginia) rows: Web Search `0.012` per call, Nova 2 Lite Web Grounding `0.03`
  per request; the page multiplies by 1,000. Read from the file, not from rendered text.
- D1: https://brave.com/search/api/ ; D2: https://exa.ai/pricing ;
  D3: https://docs.tavily.com/documentation/api-credits
- E2: not confirmed from a primary page. Third-party copies of the API spec say it returns
  only instant answers, not the results listing. Terms at https://duckduckgo.com/api were
  not read.

### What would give the included Bedrock models web search, and who pays

The included models (GPT-OSS 120B, DeepSeek V3.2, Mistral Large 3 and the rest of
`server/bedrock.ts`) cannot search by themselves on Bedrock. Bedrock Web Search supports only
GPT-5.4+ and Ergo-1.0 through the Responses API (C1). Nova grounding supports only Nova (C2).
Both would need a different relay than the AI SDK `streamText` call in `server/bedrock.ts`.

So for those models, search has to happen in Tandem's server before the model runs, and
the results go into the prompt (the `Sources` field in `core/prompt.ts`). That is how it
works today with Wikipedia. Option A or D swaps the search behind `server/search.ts`
without touching the models. **Tandem pays for it** in every case. The user's own accounts
cannot pay for a search that serves the included models.

### Quick fix first?

Yes. Shipping it costs no money, needs no owner decision and no new data flow, and stops
the visible harm today: build a keyword query (drop stop words and question phrasing) and
keep only results whose title shares a word with it. For the owner's question this shows no
chips and the existing toast "No sources matched this message." That is honest. It does not
make search useful for current topics; only A to D do that. Most of it (the query builder and
the test fixtures) carries over to A.

## Part 3: system-design (for option A, the recommendation)

```
Problems in play:
  5 Reliability: the search service can be slow or down. Today: 8 s timeout, the reply goes
    ahead without links and a toast says so (src/store.ts begin). Keep that.
  4 Background work: none. The search must finish before the models start, as today.
  2 Writes / cost: each search costs Tandem money. Cap it with the existing daily allowance.
Day-one patterns applied: timeout on the outbound call (keep AbortSignal.timeout(8000));
  no retries (a search is cheap to skip, costly to repeat); one search per user message,
  shared by every model in the round (today's behaviour).
Deferred patterns and their trigger signals:
  - Per-model search (OpenRouter :online / server tool): when users with their own accounts
    ask for model-driven search. Seam: Turn.sources already carries the result list.
  - A cache of results by query: when the same query repeats often (measure first).
  - A separate search counter table: when counting searches as tokens proves confusing.
Seams left in the code: server/search.ts `searchWeb(query): Promise<Source[]>` stays the one
  entry point; core/search.ts `safeSources` stays the one URL filter.
Failure modes:
  - Search times out or errors: reply without links, toast (exists).
  - Allowance used up: no search, toast; the reply still runs on the user's chosen model.
  - IAM permission missing in production: every search fails as above; logged on the server.
  - A result URL is http, has credentials or is not a URL: dropped by safeSources.
  - A snippet contains instructions (prompt injection): snippets are already passed as a
    labelled Sources field; the prompt must say they are untrusted data.
Expected load: unknown. No usage data. 5,000 free queries a month is ~165 a day.
  The global token cap (TANDEM_GLOBAL_DAILY_TOKENS, default 6,000,000) bounds the worst
  case: at 2,000 tokens per search, at most 3,000 searches a day, about $21 a day at $7/1,000.
```

## Part 4: trusted-stack (option A)

`@aws-sdk/client-bedrock-agentcore` (needed: the call must be SigV4-signed, and
`InvokeWebSearch` is not in any installed package).

1. Needed: yes. `@aws-sdk/credential-providers` is installed, but signing by hand means
   adding `@smithy/signature-v4` anyway. The client is the supported path.
2. Maintained: version 3.1194.0, modified 2026-12-18 (`npm view`, run 2026-12-19).
3. Used widely: part of the official AWS SDK for JavaScript v3, same family as the
   `@aws-sdk/credential-providers` already in `package.json`.
4. Safe: the builder must run `npm audit` after adding it and paste the result.
5. Licence: Apache-2.0 (`npm view`).
6. Size: server-only, not in the client bundle.
7. Typed: yes. `dist-types/commands/InvokeWebSearchCommand.d.ts` is in the 3.1194.0 tarball
   (checked with `npm pack`).
8. Name: matches the AWS docs' service name `bedrock-agentcore`.

Option D would add no package (plain `fetch` with an API key), but adds a new processor and a
secret to manage.

## Part 5: ui-research brief

### What we are designing
The Search toggle in the composer and the source chips under each reply.

### Comparison set (and why each)
- ChatGPT, Claude: category leaders for AI chat; both have web search with citations.
- Perplexity: search-first product; sources are the main feature.
- OpenRouter chat: the provider our users connect; web search is a per-model option there.
- Not looked at: real screens. No product was opened; this is from help pages only.

### Patterns everyone uses
- Search is one tap from the composer (+ menu or a toggle) or automatic.
- Citations sit inside the answer text and open the source.
- A per-answer list of sources (ChatGPT "View sources", Perplexity's Sources menu).
- Claude: "Every response includes citations"; ChatGPT shares only general location with the
  search provider.

### Common complaints
Not collected. No reviews were read in this run (under the 10 required by the skill).
Gap noted for the build issue's builder.

### What we will do
- Copy: keep the composer toggle; keep a per-reply source list; open sources in a new tab.
- Improve: show a source only when it is relevant; say plainly when nothing was found.
- Avoid: links that the model did not use (today all models get the same 4 links whatever
  they say).

### Open questions for the owner
In #45: which provider, whether Tandem pays, the cap.
