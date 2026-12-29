# ADR-0043: Six more included models

- Status: proposed
- Date: 2026-12-28
- Deciders: owner (chose the six), builder agent (tested them)
- Issue: #200

## Context

Tandem included 10 Bedrock models. Of 35 more tried on this AWS account, 20 answer "not available for this account" (every GPT-5
and GPT-6 tried, Claude 5, Grok, GLM 5.3 and 5.4). The owner chose six of the 15 that answered.

## Decision

- On by default: GLM 5, Qwen3 Coder Next, Amazon Ergo, Nemotron 3 Super, Gemma 3 27B, Claude Haiku 4.5.
- Claude Haiku 4.5 needed Anthropic's use case form, which the owner submitted on 2026-12-28. This account may send it only
  10 requests a minute, for everyone together, so it is not a default model.
- Claude Sonnet 4.6 is left out for its price.

## Cost (AWS price list, us-east-1, 2026-12-28, per 1M tokens read / written)

GLM 5 $1.00 / $3.20. Ergo $1.10 / $3.30. Qwen3 Coder Next $0.50 / $1.20. Gemma $0.23 / $0.38. Nemotron $0.15 / $0.65.
Haiku 4.5 $1.10 / $5.50. The allowance counts tokens, not dollars, so its limits do not change.

## Live check, 2026-12-28 (Tandem's instructions, a stand-in for the search service, 3 tries each)

| Model | Two ordinary requests | Exchange rate today | AFCON 2027 hosts and dates |
|---|---|---|---|
| GLM 5 | 6 of 6 | 3 of 3 | 2 of 3, one gave up after searching |
| Qwen3 Coder Next | 6 of 6 | 3 of 3 | 2 of 3, one did not search and named the wrong host |
| Amazon Ergo | 6 of 6 | 3 of 3 | 0 of 3: twice the end date was a day off, once broken text |
| Nemotron 3 Super | 6 of 6 | 3 of 3 | 0 of 3, never searched |
| Gemma 3 27B | 6 of 6 | 0 of 3, never searched | 0 of 3, never searched |

Claude Haiku 4.5, tried once each: right on both current questions with one search each, no search for two ordinary requests, and
named the colour of a test photo.

Gemma is not given the search tool. Pixtral and Gemma can therefore state an out-of-date or invented fact with confidence.
Gemma named the colour of a test photo correctly.
