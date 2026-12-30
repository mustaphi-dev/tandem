# ADR-0041: Included models search through Amazon Nova, connected models through OpenRouter

- Status: proposed
- Date: 2026-12-28
- Deciders: owner (asked for web search; to accept the provider and price), builder agent (proposed)
- Issue: #193. Changes ADR-0010.

## Context

ADR-0010 chose AgentCore Web Search. AWS refuses it on this account (403, also for the administrator role), so it was never
turned on. The IAM policy simulator reports an organisation-level deny for it, but it says the same about Nova's search,
which works, so the exact cause is not confirmed.

## Decision

- **Included models:** the `web_search` tool from ADR-0010 stays, with its cap of 2 per reply. The server now asks Amazon
  Nova 2 Lite with web grounding, and gives the model Nova's short report and up to 5 pages.
- **Connected models:** the request carries `openrouter:web_search` (Exa, at most 2 searches, 5 pages each). If OpenRouter
  refuses the tool for a model, the reply is asked for once more without it.
- **Only chat replies search.** The client marks them; titles, comparisons, summaries and syntheses share the route and don't.
- Models are told today's date.

## Cost

| | Price | Who pays |
|---|---|---|
| Nova web grounding | $0.03 a request (AWS price list, 2026-12-28) | Tandem |
| Exa through OpenRouter | $0.007 a search, plus the tokens read | the person |

A search counts 10,000 tokens of the one-time 1,000,000, so one person can spend about $3 on searches. The daily total for
everyone (6,000,000) allows at most 600 counted searches, about $18 a day. AgentCore would be $0.012 or less, so go back to it if
AWS allows it.

## Consequences

- Nova reads the pages and reports on them, so a detail can be lost or wrong. The links let people check.
- AWS says Nova's search text stays inside AWS and that citations must be shown. They are, under each reply.
- OpenRouter sends the search text to Exa, a new party. The privacy notice (#19) must name it.
- The app needs `bedrock:InvokeTool` on `arn:aws:bedrock::<account>:system-tool/amazon.nova_grounding`. The running deployment's
  session policy does not have it (checked 2026-12-28 with `deployment get`), and Amplify's scoped mode cannot add it. Each
  environment needs its own role in `full` mode, as ADR-0010 describes, with this statement in place of `WebSearch`. Then set
  `TANDEM_WEB_SEARCH=on` and deploy. **Owner's go-ahead needed. Until then only connected models search.**
- OpenRouter's tool is in beta. Its streamed citations have not been seen with a real account yet.

## Live check, 2026-12-28 (real models, 4 messages each)

GPT-OSS 120B, DeepSeek V3.2, Mistral Large 3, Nova 2 Lite, Nova Pro, Qwen3 Next, Kimi K3.1 and MiniMax M2.5 searched for both
current questions and for neither ordinary message. Qwen3 VL skipped one search and gave wrong dates. Pixtral Large takes no
tools. Replies with a search took about 5 to 13 seconds.
