# Concurrency

The bug pattern: read a value, change it in memory, write it back. Two requests or workers doing this at the same time lose an update or double-book a resource. It does not show in tests with one user.

## Pick a strategy

| Situation | Use | How |
|---|---|---|
| Records people edit in forms (profiles, documents, settings), conflicts rare | Optimistic locking | Version column. `UPDATE ... SET ..., version = version + 1 WHERE id = $1 AND version = $2`. If 0 rows changed, someone else saved first: return 409 and show both versions or reload. |
| Counters and balances | Atomic update in SQL | `UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND balance >= $1`. Never read, subtract in code, then write. |
| Scarce resources with high contention (last seats, stock, booking slots) | Pessimistic locking, short | `SELECT ... FOR UPDATE` inside a short transaction, or a unique constraint that makes double-booking impossible. |
| Workers claiming jobs | Skip locked | `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1`, then mark claimed, in one transaction. |
| Exactly-once side effects (charge, email) | Idempotency key + unique constraint | Store the key with a unique index. The second attempt hits the constraint and returns the stored result. |
| DB write plus event or external call | Transactional outbox | See `scale-ladder.md`. |

Optimistic locking suits low contention; pessimistic suits high contention. Using the wrong one either kills throughput or causes retry storms. (Verified 2026-12-19 against several engineering write-ups, including Encore and the "Backend Engineering Essentials" note.)

## Over HTTP

- Return the version as an `ETag`. Require `If-Match` on updates. Return `412 Precondition Failed` or `409 Conflict` when it does not match.
- In the UI, tell the user plainly: "This was changed by someone else. Review their changes." Never silently overwrite.

## In the front end

- Disable double submits, and still rely on server idempotency.
- Cancel or ignore stale responses (a slow search result arriving after a newer one). Use request IDs or AbortController.
- Optimistic UI updates must roll back on failure and tell the user.

## Testing

- Write at least one test that runs two operations at the same time on the same record and checks the result is correct.
- For jobs: run two workers against the same queue in a test.
