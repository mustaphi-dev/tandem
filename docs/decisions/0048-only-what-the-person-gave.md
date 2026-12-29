# ADR-0048: A rewritten CV holds only what the person gave

Status: accepted, 2026-12-29 (#219)

## Context

Models padded CVs and cover letters with claims such as "98% accuracy". A second model (GLM 5) listed every claim the source did not
support, over 5 included models and 5 requests with made-up people.

| 49 replies each | Before | After |
|---|---|---|
| Unsupported claims per reply | 8.0 | 2.1 |
| Replies with none | 1 | 18 |

## Decision

The rule beside the question now says what a good rewrite is, with examples of what not to add, and asks for up to three missing
details instead. It applies to attached files and to text of more than five lines in a message.

## Alternatives

A second model that checks each reply: more tokens and a slower answer. Worth it if this is not enough. A shorter set of
instructions overall was tested in #218 and not adopted.

## Consequences

Rewritten CVs are shorter and plainer. Some padding remains, mostly soft phrases. The rule is not used when a model writes the
synthesis.
