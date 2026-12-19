---
name: api-and-data
description: Design HTTP APIs and data models that are consistent, safe to retry, secure and easy to change, covering resources, errors, pagination, auth, idempotency, validation, migrations and data retention. Use when adding or changing an endpoint, a database table or a migration, and when reviewing back-end PRs.
---

# API and data design

## API conventions

| Topic | Rule |
|---|---|
| Resources | Plural nouns: `/invoices`, `/invoices/{id}`. Actions that are not CRUD: `POST /invoices/{id}/send`. |
| Methods | GET reads and never changes anything. POST creates or runs an action. PATCH updates part. PUT replaces. DELETE removes. |
| Status codes | 200 ok, 201 created, 204 no content, 400 bad input, 401 not signed in, 403 not allowed, 404 not found, 409 conflict, 422 validation failed, 429 too many requests, 5xx server fault. |
| Errors | Use Problem Details (RFC 9457, which replaced RFC 7807; verified 2026-12-19): `application/problem+json` with `type`, `title`, `status`, `detail`, and field errors in an extension member. Same shape for every error. |
| Field names | One case style across the API (`snake_case` or `camelCase`). Never mix. |
| Dates | ISO 8601 in UTC: `2026-12-19T08:30:00Z`. |
| Money | Integer minor units plus currency: `{"amount": 1999, "currency": "GBP"}`. |
| IDs | Opaque strings (UUIDs). Do not expose sequential IDs that let people guess other records. |
| Pagination | Cursor-based for lists that grow: `?limit=50&cursor=...`, response includes `next_cursor`. Cap `limit`. |
| Filtering and sorting | Explicit allowed fields only. Never pass user input straight into a query. |
| Versioning | Additive changes need no new version. Breaking changes need a new version or a deprecation period with a `Deprecation` header and a date. |
| Docs | OpenAPI spec kept in the repo and checked in CI against the code. |

## Safety

- **Validate every input on the server** with a schema (Zod, Valibot, Pydantic). Reject unknown fields.
- **Authorise every request on the server.** Check the user owns or may access the specific record, not just that they are signed in. Missing per-record checks (IDOR) are one of the most common real bugs.
- **Idempotency** for every create and side-effect endpoint: accept an `Idempotency-Key` header, store the key with the result, return the stored result on retry. Store webhook event IDs so redelivery does nothing.
- **Rate limit** sign-in, sign-up, password reset, anything that sends email or SMS, and anything that costs money.
- **Never return** secrets, password hashes, internal IDs of other users, stack traces or framework versions.
- **Timeouts** on every outbound call. Retries with backoff and a cap, only for safe operations.
- **CORS:** allow only known origins. Never `*` with credentials.

## Sessions and auth

- Prefer server sessions in an `HttpOnly`, `Secure`, `SameSite=Lax` (or `Strict`) cookie, with session data in a shared store. Explain the choice in an ADR.
- If using tokens, keep them out of `localStorage`. Short-lived access tokens, rotating refresh tokens.
- Use a proven auth library or provider. Do not write password hashing yourself. If you must store passwords, use Argon2id or bcrypt via a maintained library.
- Offer MFA for accounts that hold money or sensitive data.

## Data model

- Every table has a primary key, `created_at` and `updated_at` (UTC).
- Foreign keys and `NOT NULL` where the data must exist. Unique constraints for things that must be unique (emails, idempotency keys).
- Index every column used in a `WHERE`, `JOIN` or `ORDER BY` on a large table. Check with `EXPLAIN`.
- Soft delete only where there is a real need to restore. Otherwise delete, so retention rules are met.
- Mark personal data columns in the schema or a data map. Each has a purpose and a retention period (UK and EU law).
- Encrypt sensitive fields at rest if the database is shared or backups leave your control.

## Concurrency

Any record two people or workers can change at once needs a strategy. See `system-design/references/concurrency.md`.

## Migrations

- One migration per change, in version control, run by CI or the deploy, never by hand on production.
- Safe on a live table: add columns as nullable first, backfill in batches, then add constraints. Do not rename or drop in the same release that stops using a column.
- Every migration has a tested rollback or a written reason why it cannot be rolled back.
- Back up before destructive migrations.

## Output

When reviewing or designing, list: endpoints with method and status codes, request and response schemas, auth rule per endpoint, idempotency handling, data changes, migration plan, and personal data touched.
