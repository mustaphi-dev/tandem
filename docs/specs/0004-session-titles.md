# Spec 0004: Session titles that summarise the session

Issue: #48. Status: draft, 2026-12-19, planner. Owner report 2026-12-19: a session was titled
"Most trending ADEs out there for".

## 0. Should we build this (short)

```
Idea: After the first reply, a model writes a short title for the session. The current
word-trimming title stays as the instant placeholder and as the fallback.
Verdict: BUILD SMALL TEST

Strongest case against:
1. It sends the first message and reply to a model a second time, only to name the session.
   More processing of user content for a cosmetic gain.
2. It costs tokens on every new session (Tandem's allowance or the user's own account).
3. Auto-titles fight with people who rename. ChatGPT users report the auto-title
   overwriting a name they had just typed:
   https://community.openai.com/t/please-preserve-manually-renamed-chat-titles/1403390 ,
   https://community.openai.com/t/lock-manually-renamed-chat-titles/1398610

Untested assumptions:
- People use the sidebar titles to find sessions again.
- A model title is better than a better word-trimmer. (A better `titleFrom` alone cannot
  summarise a reply; it only sees the question.)

Existing options: ChatGPT and Claude both name a chat automatically after the first exchange
and let you rename it (rename steps: https://www.guideflow.com/tutorial/how-to-rename-a-chat-in-chatgpt ;
no official doc found on how titles are made).

Smallest test: one title call per new session, no retries, no re-titling later. Check the
owner's example and 10 sessions by hand.

What would change this verdict: the owner prefers no extra model call; then improve
`titleFrom` only.
```

UI research: two products (ChatGPT, Claude), help pages and forum threads only. Users expect:
the title appears on its own shortly after the first answer; renaming wins and sticks.
Complaint to avoid: a title the user typed being replaced.

## 1. Problem and scope

- **Problem:** `titleFrom` (`src/workspace.js`) trims the first request to 6 words, so
  titles are cut-off questions, not summaries.
- **Who:** anyone with more than a handful of sessions in the sidebar.
- **Done when:** after the first reply of a new session, the title becomes a 2 to 6 word
  summary written by a model, unless the user renamed the session first. If the call fails,
  the `titleFrom` title stays.
- **Out of scope:** re-titling later in the session, titling imported or invited sessions,
  a "lock title" setting, server changes.

## 2. Flow

1. User sends the first message. The title becomes `titleFrom(...)` at once (exists,
   `src/store.ts` `begin`).
2. The first model reply finishes.
3. Tandem asks one model for a title, with the first request and the start of that reply.
   -> success and the title is still the one `titleFrom` set: replace it and save.
   -> the user renamed the session meanwhile (title differs): discard the result.
   -> failure (network, 429 allowance used up, 401, empty or junk output): keep the fallback.
      No toast; nothing the user must do.
   -> the session was deleted or the round stopped before any reply: no call.

Which model and who pays:
- First reply from an **included** model: title with an included model (Nova 2 Lite when it
  is enabled, else the model that replied). Tokens count against the user's included daily
  allowance through the existing `/api/reply` route, so Tandem pays and the cap applies.
- First reply from the user's **own account**: title with that same model and account. No
  new recipient sees the content; the user pays (a call of a few hundred tokens).

## 3. States

| Element | Before reply | Success | Failure | Renamed meanwhile |
|---|---|---|---|---|
| Session title (header, sidebar, tab) | `titleFrom` text | model title | `titleFrom` text | user's text |

No spinner or extra UI.

## 4. Edge cases

- The user renames while the title call runs: the result is discarded.
- Two tabs: whichever saves last wins under the existing record revision check.
- Model output with quotes, a "Title:" prefix, Markdown, several lines or over 60 characters:
  clean it (strip quotes, prefixes and Markdown, first line, max 6 words / 60 characters);
  if nothing is left, keep the fallback.
- A first message with only attachments: the prompt uses the attachment names, as
  `titleFrom` does.
- Invited (guest) sessions: never titled by the guest (`s.guest` set).
- Prompt injection in the user's text ("call this session X"): harmless; the output is only
  a title and is cleaned.

## 5. Data and API

- No new endpoint. The client calls the existing `request('reply', { accountId, model, prompt })`
  and reads the stream with `readStream` (`src/openrouter.ts`).
- No new stored data. The title is already part of the session record.
- Personal data: the first request and up to ~1,000 characters of the first reply go to a
  model the session already used (or, for included models, to Bedrock, which already
  receives them). No new recipient.

## 6. Acceptance criteria (become tests)

```
Given a new session whose title is titleFrom(first request)
When the first reply finishes and the title model returns "Trending agentic dev environments"
Then the title is "Trending agentic dev environments" and the session is saved

Given the user renamed the session to "My ADE notes" before the title call returned
Then the title stays "My ADE notes"

Given the title call fails or returns only quotes and whitespace
Then the title stays the titleFrom text

Given the first reply came from an OpenRouter account
Then the title call uses that account and model, not the included one

Given a guest session
Then no title call is made
```

## 7. Risks and decisions

- Risk flags: user content, AI feature. No ADR: no new service, no new stored data, no
  change to auth or storage. UK, EU and US compliance runs are required (AI feature using
  user content).
- Privacy notice (#20): say that the first message and reply are used once to name the
  session, by the same model provider.
