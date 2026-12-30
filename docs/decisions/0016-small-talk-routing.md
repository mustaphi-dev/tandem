# ADR-0016: Small talk goes to one model, and the reply prompt ends with the person's message

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (to accept), builder agent (proposed)
- Issue: #103

## Context

The owner's session on 2026-12-19 (Co-create, included models GPT-OSS 120B, DeepSeek V3.2 and
Mistral Large 3) went wrong in two ways:

- "hello" got three replies, and each asked questions about a product nobody had mentioned.
- "@DeepSeek what is B2B?" was not answered. DeepSeek wrote "Building on Mistral's questions…" and
  asked more questions.

Issue #103 traced both to our own code, not to the models:

- `route()` (`src/models.ts`) sends every message without an `@` to every selected model, so a
  greeting gets up to three replies (`send()` in `src/store.ts` caps a round at three).
- `buildPrompt` (`core/prompt.ts`) put the person's message in a `Current request` field in the
  header, so the prompt ended on the last transcript line, here Mistral's bullets. Nothing said the
  question was addressed to DeepSeek, although `recipients` on the turn already held that.
- The reply instruction asked every model to "add a different point" and to name others "if you
  are building on" their point, and the Co-create mode line said "Build on prior contributions."
  Nothing said that answering the question is enough.
- The Format field `Later shared draft: Product brief` (the `freshSession()` default) was in every
  reply prompt, even on an empty session, so a greeting read as the start of a product.
- Every reply had to end with "Takeaway:", including greetings and one-line definitions.

Live on Bedrock (us-east-1, 3 runs each, results in the PR #103 description), 1 of 3 DeepSeek
runs on the old prompt did not define B2B at all, and 3 of 3 opened with "build on" or
"Building on".

## Options considered

1. **Send small talk to one model, and rewrite the reply prompt** (chosen). A short English regex
   in `route()` sends a message that is only a greeting, thanks or goodbye to the lead, or the first
   model if there is no lead. `@all` and `@Name` still choose. The prompt puts the person's latest
   message last, labelled "addressed to you" when it was sent to this model only, and the
   instruction asks for the answer first, one voice, and a Takeaway only on a recommendation or
   decision.
2. **Prompt changes only.** Each model would answer "hello" briefly, but the person would still
   get three greetings in a row, and the Composer would still say "3 models".
3. **Ask a model to classify each message before routing.** Handles every language, but adds a
   model call, its latency and its cost to every message, for a case a regex covers in English.
4. **Do nothing.** Every new session starts with three product questionnaires.

## Decision

Option 1. `route()` is the one place every caller (the Composer label, `send()`, and the
server's `recipients()` in `core/runner.ts`) asks who replies, so the routing change is made only
there.

## Why

- One function changes behaviour for the client, the label and the server at once.
- A greeting needs one reply. Picking the lead keeps the person's own choice of who speaks first.
- The last thing a model reads is what it is most likely to answer. Putting the message last and
  saying who it is for fixed the B2B case in 3 of 3 live runs.
- A regex is free and predictable. Its limit is stated in the code.

## Consequences

- Good: "hello" gets one short reply. A direct question is answered in the first sentence. Replies
  no longer recap other models.
- Trade-off, handled: putting the person's message last broke the turns that answer a model, not
  the person. A model called by another model's `@Handle` (`core/runner.ts`, every mode except
  Parallel) and the next speaker in Critique and Handoff used to read that model's turn last. With
  the person's message last, the PR #108 review measured Mistral re-answering the person's
  already-answered question in 5 of 5 runs when GPT @-called it (0 of 5 before). So `buildPrompt`
  now writes that model turn after the person's message, as the last block (`Latest message, from
  GPT, addressed to you` when it @-mentions this model, `Latest message, from GPT` in Critique or
  Handoff with no quote), and the instruction says to answer it and treat the person's message as
  context. After the fix, 5 of 5 @-called runs answered GPT's question first and none re-answered
  the person. This is decided from `messages` alone, so `core/runner.ts` does not change.
- Bad, and accepted: small talk in other languages, or mixed with a task in one message, still
  reaches every model. The regex has a `ponytail:` comment naming this. A greeting sent with
  attachments also reaches every model, because files mean there is work to look at.
- Bad, and accepted: a small-talk reply still feeds its first sentence into "Combine takeaways"
  through the runner's fallback (`core/runner.ts`), as forced Takeaway lines did before.
- Follow-up work: none planned. If owners write in other languages, extend the regex or use
  option 3.

## Security and UK compliance impact

None for attack surface or personal data: no new data, storage or service. The person's name stays
out of prompts (`void person` in `buildPrompt`). The Art 50(1) sentence "If anyone asks whether you
are a person, say you are an AI model." is kept word for word, and
`tests/ai-disclosure.test.mjs` and `tests/reply-coherence.test.mjs` both assert it. The new wording
sets tone and length only. It gives the models no persona or human name.

AI Act category: unchanged from the "Model replies" rows of ADR-0011, Art 50 transparency
(interactive and text-generating), not high-risk and not prohibited. This change alters who replies
and the prompt wording, not the purpose or the people it is used on.

## How we will know it was right

`tests/reply-coherence.test.mjs` builds the owner's transcript and checks the prompt text and the
routing. Revisit if owners report a greeting that got no reply or three, or a direct question that
was not answered first.
