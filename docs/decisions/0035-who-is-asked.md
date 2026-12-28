# ADR-0035: A small model reads who is asked, and code limits what it can decide

- Status: proposed
- Date: 2026-12-27
- Deciders: owner (approved the design), builder (Claude Code)
- Issue: #179

## Context

Every model named with an @ got a turn, so a model that was only mentioned replied too. Models did not know what the synthesis is and could not write it.

## Options considered

1. **A list of words such as “from” and “with”.** Instant and free, but it misses other wording and other languages. The owner rejected it.
2. **Only tell the models in their instructions.** Each model reads them differently, and one that should stay quiet has already been called and paid for.
3. **One short question to a small model, with code checking the answer.** Follows meaning in any language. Costs a short wait.
4. **Do nothing.**

## Decision

Option 3, only when a message names two or more models. Code accepts only names from that message. If the check fails or takes over 5 seconds, everyone named replies, as before. The page says who was mentioned but not asked, with a button to ask them.

A model asked for the synthesis ends its reply with a signal line, which Tandem removes. Code starts the document only when the person's own message was read as asking for it, the person can edit, and that message has not already caused one. Changes to an existing synthesis wait for approval.

Mistral Large 3 reads the messages. On 2026-12-27, three included models read 40 messages twice and 20 unseen messages three times, in English, Pidgin and nine other languages (`tests/addressed-cases.mjs`):

| Model | Right models, tuned | Right models, unseen | Synthesis, unseen | Typical wait | Tokens |
|---|---|---|---|---|---|
| Mistral Large 3 | 77/80 | 58/60 | 59/60 | 0.5 s | 364 |
| GPT-OSS 120B | 75/80 | 60/60 | 60/60 | 1.8 s | 766 |
| DeepSeek V3.2 | 60/80 | 51/60 | 58/60 | 1.1 s | 363 |

GPT-OSS was as accurate, but slower and used twice the tokens. Qwen3 Next and Nova 2 Lite did worse in a first run; most of Nova's failures were refused requests, so its accuracy is unknown.

## Consequences

- Good: a mentioned model stays quiet and costs nothing, and models can write the synthesis when asked.
- Bad, and accepted: about half a second and 360 tokens more on these messages. The reading is sometimes wrong. A message is saved once it is read, so closing the tab in that moment loses it.
- Follow-up work: none.

## Security and UK compliance impact

The text of the message goes to an included model on Amazon Bedrock, also in a session that uses only the person's own accounts. Titles, comparisons and summaries already do this. The answer is untrusted: it can only choose between names the person typed and answer yes or no. No new data type is stored apart from the names of mentioned models. The synthesis keeps its AI label (EU AI Act Art 50).

## How we will know it was right

People rarely press “Ask”. Revisit if they often do, or if a model writes a synthesis nobody asked for.
