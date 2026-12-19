# Spec 0005: Models search the web when they need to

Status: draft, 2026-12-19, planner. Replaces Part 2 of spec 0003 (branch `agent/planner-log-5`).
Owner, 2026-12-19: "i dont want a custom search button. agents can perform search when need be."
Evidence, options, cost and compliance: `docs/research/2026-12-19-model-driven-search.md`.
Issues: #45 (owner decision), #47 (part 1, server), #79 (part 2, client), #80 (OpenRouter follow-up).

## 1. Problem and scope

- **Problem:** Search today is a button that looks up Wikipedia once, before any model runs, and
  shows the same links under every reply. The owner wants no button. Each model should search
  the live web by itself when a question needs it.
- **Who:** a non-technical person asking about something recent, who expects the models to look
  it up without being told.
- **Done when:**
  - Asked "what are the most trending ADEs out there for developers?", an included model that
    can use tools shows "Searching: …" and then answers with links to current pages about the
    topic, under its own reply. No button is pressed.
  - Asked "rewrite this paragraph", no model searches.
  - No model makes more than 2 searches in one reply. Every search counts against the
    person's included daily allowance.
  - The Search button, the automatic pre-reply lookup and `wantsSources` are gone.
- **Out of scope:** OpenRouter models (follow-up issue); synthesis and titles searching;
  a search results page; domain or date filters; a fallback search for models without tool use.

## 2. User flow

1. The user sends a message to one or more included models.
2. Each model starts answering.
   -> it needs current facts: its bubble shows "Searching: <query>"; Tandem searches; the
      model goes on writing. It may search once more.
   -> it does not need to: it answers as today.
3. The reply finishes. Under it: the links that model was given (title, link; extract as the
   tooltip). A model that did not search shows no links.
   -> search failed, timed out (8 s), or no permission: the model is told and answers without
      links.
   -> the person's allowance runs out mid-reply: the model is told "Search is paused" and
      answers without new links.
   -> the user presses Stop: the reply stops; no further searches (the abort signal reaches
      the tool).

## 3. Screens and states

| Element | Empty | Loading | Error | Success | Permissions |
|---|---|---|---|---|---|
| Live reply bubble | as today | "Searching: <query>" in the existing typing status (`role="status"`) | the model's own words; no toast | text streams | as today |
| Links under a reply | hidden | n/a | hidden | up to 10 chips for that reply | everyone in the session sees them |
| Composer | no Search button | | | | |

## 4. Edge cases

- The model calls the tool with an empty query: error result, no AWS call, not counted.
- The query is over 200 characters: trimmed to 200 (AWS limit).
- Parallel tool calls in one step: each counts against the cap of 2.
- The same URL from two searches: shown once.
- A result URL that is not `https:`, or has a username or password: dropped.
- Old sessions: links stored on the user's turn keep showing under those replies.
- Invited people: searches count against their own allowance (`owner` is the caller).
- A model flagged `search: false` (no tool use on ConverseStream, such as Pixtral Large): no
  tool; it answers as today.

## 5. Data and API

- `POST /api/reply` (included models): the model gets a `web_search` tool, input
  `{ query: string }`. New stream events, sent before the related text:
  - `data: {"tandem":{"search":"<query>"}}` when a search starts
  - `data: {"tandem":{"sources":[{"title","url","snippet"}]}}` when it returns
  Clients that do not know them ignore them (`src/openrouter.ts:108-117`).
- Search backend: AgentCore Web Search `InvokeWebSearch`, `web-search.v1`, us-east-1,
  `maxResults: 5`, 8 s timeout. Results go to the model as untrusted data, each extract capped at
  1,000 characters. The client gets the same results through `safeSources` (280-character
  snippet).
- Counting: `usage()` before each search; `record(db, owner, SEARCH_TOKENS)` after each AWS call.
- Stored: `Turn.sources` on the **reply** turn (title, URL, snippet). No new table, no migration.
- Removed: `POST /api/search`, `src/search.ts`, `wantsSources`, `searchQuery`, `wikiResults`,
  `Session.web`.
- Personal data: the query the model writes goes to AWS. See the research file, section 10.
- system-design output: research file, section 9.

## 6. Acceptance criteria

```
Given a mock model that calls web_search("agentic development environments") and then writes text
When /api/reply streams it
Then the stream has a search event, a sources event, then the text, and record() was called once with SEARCH_TOKENS

Given a mock model that calls web_search 3 times
Then the AWS client is called 2 times and the third tool result says the limit is reached

Given a person with no allowance left
When the model calls web_search
Then the AWS client is not called and the tool result says search is paused

Given an AWS client that throws or takes longer than 8 s
Then the tool result is an error message, the reply finishes, and nothing is logged with the query

Given a stream with a search event then text
When the client renders the live reply
Then the bubble shows "Searching: <query>" until text arrives, and the finished reply shows its own links

Given an old session whose user turn has sources
Then those links still show under its replies
```

## 7. Risks and decisions

- Risk flags: personal data, new dependency (`@aws-sdk/client-bedrock-agentcore`), infra (IAM),
  pricing (Tandem pays per search). ADR `docs/decisions/0010-model-driven-web-search.md`
  (number reserved earlier for web search). UK, EU and US compliance in each PR.
- Privacy notice (#19, PR #27): the recipient changes from Wikimedia to AWS AgentCore Web Search,
  and the text sent is written by the model.
- Owner decisions (#45): AgentCore or not; Tandem pays with the cap; `SEARCH_TOKENS`; adding the
  IAM permission to preview and production.
