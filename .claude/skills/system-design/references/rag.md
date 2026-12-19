# RAG and AI features over your own data

Retrieval-augmented generation: find relevant pieces of your data, give them to the model, have it answer from them.

Key point from production write-ups: most bad answers come from retrieval, chunking or context assembly, and the model then turns that into a confident wrong answer (verified 2026-12-19, several 2025 to 2026 practitioner write-ups). Fix retrieval before changing models or prompts.

## Before building

- Is RAG needed? If the data fits in the model's context and changes rarely, put it in the prompt. If the answer comes from structured data (orders, invoices), query the database and let the model explain the result.
- What questions will users ask? Write 30 to 50 real examples with the expected answer and source. This becomes the evaluation set. Without it, you cannot tell if a change helped.

## Ingestion

- Keep the source of truth in your database. The vector index is derived and can be rebuilt.
- Store metadata with every chunk: source document, section, date, tenant ID, permissions. Filter on it at query time.
- Chunk by structure first (headings, sections, paragraphs), not by fixed character counts that cut sentences. Keep a link from each small chunk to its parent section, so you can retrieve precisely and still give the model enough context (hierarchical chunking).
- Re-index when documents change. Track the embedding model version; changing it means re-embedding everything.
- Strip or neutralise instructions inside documents. Retrieved text is data, never instructions (prompt injection).

## Retrieval

- Hybrid search is the expected baseline in 2026: keyword search (BM25 or Postgres full-text) plus vector search, merged (for example with reciprocal rank fusion). Keyword search catches exact names, codes and IDs that vectors miss. (Verified 2026-12-19, practitioner sources.)
- Rerank the top results with a cross-encoder or reranking model before sending them to the LLM.
- Always filter by tenant and permissions **in the query**, not after. Never let one customer's chunks reach another customer's answer.
- Start with Postgres plus pgvector if you already use Postgres. Move to a dedicated vector database only when measured size or latency needs it.

## Generation

- Tell the model to answer only from the provided sources and to say when they do not contain the answer.
- Return citations: which chunks were used. Show them in the UI.
- Set limits: max tokens, timeout, max retrieved chunks. Stream the response.
- Have a fallback when retrieval finds nothing relevant: say so, do not guess.

## Evaluation and monitoring

- Run the evaluation set on every change to chunking, retrieval, prompt or model. Track: did it retrieve the right source (recall), did the answer use only the sources (faithfulness), was the answer correct.
- Log each query, retrieved chunk IDs, scores, model, tokens, latency and user feedback, without storing personal data you do not need.
- Review low-rated answers weekly. Most fixes will be in chunking and retrieval.

## Cost and safety

- Cache embeddings for unchanged chunks. Cache answers only for identical, non-personal questions.
- Rate limit per user and tenant. Put a monthly cap on AI spend.
- Personal data sent to a model provider is a data transfer: check the provider's terms, region and retention, and record it (see the compliance skills).
- Under the EU AI Act, users must know they are interacting with AI (see `eu-compliance`).
