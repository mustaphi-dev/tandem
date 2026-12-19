# The scale ladder

Each row: what the pattern is, the signal that says you need it, the seam to leave now, and what it costs. These are well-established engineering patterns; thresholds are rough conventions, not rules. Measure your own system.

## Reads

| Pattern | Add when (signal) | Seam to leave now | Cost |
|---|---|---|---|
| Database indexes | Any query on a table that will grow. Day one. | n/a | Slower writes, small |
| Query fixes (N+1, select only needed columns) | Slow pages, many queries per request | Data access in one layer (repository or service), not scattered in views | Low |
| HTTP caching (Cache-Control, ETag, CDN for static assets) | Public pages or assets read often | Correct cache headers from the start; versioned asset filenames | Low |
| In-process cache | Same expensive computation repeated per server, staleness OK | Wrap the call in one function so a cache can sit in front | Memory per server; data can differ between servers |
| Shared cache (Redis, Memcached) | Measured hot reads the database struggles with, after indexes and query fixes | Same wrapper; a clear key format; decide what invalidates each entry | New service to run; cache invalidation bugs; stale data |
| Read replicas | Database CPU high from reads; reports slowing the app | Separate "read" and "write" data access paths in code | Replication lag: users may not see their own write. Route "read your own writes" to the primary. |
| Search engine (Postgres full-text first, then a dedicated one) | Users search text; `LIKE '%x%'` is slow or results are poor | Search behind one module | Another store to keep in sync |

Caching rules when you do add it: cache on read, invalidate on write, set a TTL on everything, never cache per-user data under a shared key, and log hit rate. If you cannot say what invalidates an entry, do not cache it.

## Writes

| Pattern | Add when (signal) | Seam to leave now | Cost |
|---|---|---|---|
| Transactions | Two writes must both happen or neither. Day one. | n/a | n/a |
| Batching | Many small writes of the same kind (events, analytics) | Write through one function | Data lands a bit later |
| Async writes via a queue | Writes are slow and the user does not need the result now | Background job interface (see below) | Need retries, dead letters, user-visible status |
| Partitioning a table (by time or tenant) | Single tables in the hundreds of millions of rows, slow maintenance | Tenant ID and created_at on every row | Queries must include the partition key |
| Sharding across databases | Last resort. One large Postgres server goes very far. | Tenant ID everywhere | Very high. Cross-shard queries and transactions get hard. |

## Background work

| Pattern | Add when (signal) | Seam to leave now | Cost |
|---|---|---|---|
| Jobs table in Postgres, workers claim with `FOR UPDATE SKIP LOCKED` | Day one for email, PDFs, imports, slow AI calls | `enqueue(job)` function used everywhere | Low |
| Managed queue or job library (for example BullMQ, Celery, cloud queues) | Job volume or scheduling outgrows the table | Same `enqueue` interface | New service |
| Transactional outbox | You must write to the DB and publish an event or call another service, and both must happen | Write the event to an `outbox` table in the same transaction; a worker sends it | Low. Prevents "saved but never sent" bugs. |
| Event streaming (Kafka and similar) | Many services consume the same events at high volume | Outbox above | High. Rarely needed early. |

Every job: idempotent (safe to run twice), has a max retry count with backoff, goes to a dead-letter list after that, and its status is visible to the user if they are waiting on it.

## Real-time

| Pattern | Add when | Notes |
|---|---|---|
| Polling | Updates every few seconds are fine | Simplest. Start here. |
| Server-Sent Events | Server pushes to client one way: notifications, progress, AI streaming | Works over plain HTTP |
| WebSockets | Two-way, low latency: chat, collaboration, games | Needs connection handling across servers (a pub/sub layer once you have more than one server) |
| CRDTs or operational transforms | Several people edit the same document at once | Use a library. Do not write your own. |

## Reliability

| Pattern | Add when | Seam |
|---|---|---|
| Timeouts, retries with backoff and jitter, retry caps | Day one | One HTTP client wrapper |
| Idempotency keys | Day one for creates and webhooks | Middleware |
| Circuit breaker / fail fast | A dependency's outages slow your whole app | Same client wrapper |
| Graceful degradation | A non-critical feature fails (recommendations, avatars) | Feature boundaries; the page still loads without it |
| Rate limiting | Day one on auth and anything costly; per user or tenant later | Middleware |
| Health checks and readiness | Before first deploy | `/healthz`, `/readyz` |
| Multi-region | Only with a real uptime requirement and the budget | Stateless servers, managed DB with replicas |

## Reads vs writes (CQRS)

Separate read models (denormalised views, materialised views, search indexes) when reads and writes need different shapes and the join-heavy reads are slow. Start with a Postgres materialised view or a summary table updated by a job. Full CQRS with separate stores is rarely needed early.

## Multi-tenancy

| Model | When | Notes |
|---|---|---|
| Shared tables with `tenant_id` | Default for SaaS | Enforce in every query. Postgres Row Level Security adds a second guard. |
| Schema per tenant | Strong isolation needs, few large tenants | More migrations to run |
| Database per tenant | Contract or regulation requires it | Highest cost |

## Architecture shape

- Start with a **modular monolith**: one deployable, clear module boundaries, no module reaching into another's tables.
- Split a module into a service only when it has a different scaling need, a different team, or a different release cycle. Write the reason in an ADR.
- Every network hop adds latency, a failure mode, and something to monitor.

## Cost awareness

- Know the cost per user or per request of the main flow, including AI tokens. Write it in the ADR.
- Put limits on anything billed per use (AI calls, SMS, emails, storage) per user and per tenant.
