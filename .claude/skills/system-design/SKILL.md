---
name: system-design
description: Make architecture decisions that are right for today's size but leave room to grow, covering reads, writes, real-time, background jobs, reliability, caching, concurrency, multi-tenancy, search and RAG. Use when designing a new system or feature that stores data, calls other services, or uses AI retrieval, when a PR adds infrastructure, and when something is getting slow or failing under load.
---

# System design

Two failures to avoid:

1. **Naive:** works for one user on a laptop. Breaks on the second server, the first retry, or the first slow dependency.
2. **Over-built:** Kafka, microservices, Redis and Kubernetes for 50 users. Slow to change, expensive, more ways to fail.

The goal is the simplest design that is correct today, with **seams** that let you add the next pattern later without a rewrite.

## Step 1: Name the problems

Most systems are a mix of a few problems. Write which apply in the spec or ADR. (Framing from the owner's system design notes, based on @medbouhezza's "6 problems".)

| # | Problem | Question |
|---|---|---|
| 1 | Reads | Will many people read the same data? |
| 2 | Writes | Will many people write at once? |
| 3 | Real-time | Must the user see changes immediately? |
| 4 | Background work | Can some work happen after the response? |
| 5 | Reliability | What happens when a part fails or a response is lost? |
| 6 | Reads vs writes | Do reads and writes need different shapes or scale? |

Plus, for most products: **7. Concurrency** (two users or workers touching the same record), **8. Tenancy** (data of different customers kept apart), **9. Search and retrieval** (including RAG for AI features).

## Step 2: Always do these (day one, any size)

These are cheap now and painful to add later. Not doing them is a bug, not a trade-off.

- Stateless app servers. Sessions and uploads in shared storage, never on local disk.
- Idempotency keys on every create and side-effect endpoint, and on webhook handlers.
- Timeouts on every outbound call. Retries only for safe operations, with backoff and a cap.
- A request ID through every log and trace.
- Database constraints (foreign keys, unique, not null) so bad data cannot get in even if code is wrong.
- Optimistic concurrency (a version column) on records that two people can edit. See `references/concurrency.md`.
- Indexes for every query pattern you ship.
- Pagination on every list endpoint.
- Tenant ID on every row and every query if the product has organisations or teams.
- Slow work (email, PDFs, AI calls over a few seconds, imports) goes to a background job, even if the "queue" is a database table at first.

## Step 3: Know the ladder, climb only when a signal appears

`references/scale-ladder.md` lists each pattern with the **signal** that means it is time, the **seam** to leave now so adding it later is easy, and the **cost** of adding it. Do not add a pattern without its signal, measured, written in the ADR.

## Step 4: AI and retrieval

If the feature uses an LLM over your own data, read `references/rag.md` before building. Most bad AI answers are retrieval failures, not model failures.

## Output (ADR or spec section)

```
Problems in play: 1, 4, 5, 7 (why for each)
Day-one patterns applied: list
Deferred patterns and their trigger signals: list
Seams left in the code: list (file or module)
Failure modes and what happens in each: list
Expected load now and in 12 months (rough numbers, and where they came from)
```

If the numbers are guesses, say so.
