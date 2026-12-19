# Spec 0003: Search that finds relevant, current sources

Status: draft, 2026-12-19, planner. Owner report 2026-12-19 (unrelated links with Search on).
Research, options and verdict: `docs/research/2026-12-19-web-search.md` (BUILD SMALL TEST).
Issues: #46 (Part 1, quick fix), #45 (owner decision), #47 (Part 2, live search).
Spec number 0002 is left free for other planners' work in flight.

## 1. Problem and scope

- **Problem:** With Search on, Tandem asks Wikipedia with the raw question and shows
  whatever comes back, so the owner's question about "ADEs" got Call of Duty and GTA links.
  The owner expected the models to search the live web with no setup.
- **Who:** a non-technical person who turns Search on to get current, checkable answers.
- **Done when:**
  - Part 1 (quick fix): no source chip appears unless its title shares a keyword with the
    question. The owner's question shows no chips and the toast "No sources matched this
    message."
  - Part 2 (live search, after the owner decides): the same question returns current web
    pages about agentic development environments, shared by all models in the round, with
    no setup by the user, for included and OpenRouter models alike.
- **Out of scope:** per-model search (OpenRouter `:online`), image results, a search
  results page, search on by default, changing models.

## 2. User flows

Ask with Search on (exists; unchanged steps):

1. User turns on Search (composer button) and sends a message.
2. Toast "Looking up sources…".
   -> results found: the reply streams; chips under each reply list the sources.
   -> nothing relevant: toast "No sources matched this message."; replies run without links.
   -> search failed or timed out (8 s): toast "Search is unavailable, so this reply has no
      links."; replies run.
   -> (Part 2) daily allowance used up: toast says search is paused until midnight UTC;
      replies run on the chosen models.
   -> user presses Stop during the lookup: nothing is sent (exists).

## 3. Screens and states

| Screen | Empty | Loading | Error | Success | Permissions |
|---|---|---|---|---|---|
| Composer Search button | off | n/a | n/a | on (`aria-pressed`) | disabled in view-only sessions (exists) |
| Source chips | hidden | toast "Looking up sources…" | toast, no chips | up to 4 chips (title, link) | everyone in the session sees them |

Button title (Part 2): describes what it does without naming a vendor, for example
"Search the web and show the sources under each reply".

## 4. Edge cases

- A question of only stop words ("what is it?"): no search (`query.length > 2` check exists).
- Over 200 characters: Part 2 trims the query to the provider limit (AgentCore: 1 to 200).
- Non-English questions: keyword filter must not drop every result for non-Latin scripts
  (compare with Unicode letters, as `titleFrom` does).
- A result URL that is http, has a username or password, or is not a URL: dropped.
- Snippets with instructions in them: passed only as data in the Sources field.
- Invited people: they use their own allowance for search (GOAL.md rule: never the owner's).

## 5. Data and API

- `POST /api/search` stays; body `{ query }`, response `{ results: Source[] }`.
- Part 2 records each search against the caller's included daily usage (`record()` in
  `server/bedrock.ts`), weight set by the owner (#45), and refuses with 429
  when the allowance is used up, like the model routes.
- Personal data: the search text leaves Tandem (today to Wikimedia; Part 2 to AWS in the
  same account as Bedrock). Sources (title, URL, snippet) are saved in the session, as today.
- No new table. No migration.

## 6. Acceptance criteria (become tests)

```
Given the Wikipedia response recorded for "what are the most trending ADEs out there for developers?"
When wikiResults filters it against that question
Then no sources are returned

Given "@GPT /parallel compare agent marketplaces for hiring"
When searchQuery builds the query
Then it is "compare agent marketplaces hiring" (mentions, commands and stop words removed)

Given a Wikipedia result titled "2022 FIFA World Cup" for "who won the 2022 world cup"
Then it is kept

(Part 2) Given a user with no included allowance left
When they send a message with Search on
Then /api/search returns 429 and no search call is made
```

## 7. Risks and decisions

- Risk flags (Part 2): personal data, new dependency, infra (IAM permission), external
  service. ADR `docs/decisions/0010-live-web-search.md`. UK, EU and US compliance runs.
- Privacy notice (#20, PR #27) must name the search recipient: Wikimedia today; AWS
  (AgentCore Web Search) after Part 2.
- Owner decisions: provider, whether Tandem pays, the search weight against the allowance.
