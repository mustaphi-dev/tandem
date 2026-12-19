# ADR-0009: Keep a keyed-hash deletion record for 12 months, with manual holds

- Status: proposed
- Date: 2026-12-19
- Deciders: owner (approved the shape on #42; to accept), builder agent (proposed)
- Issue: #42 (follows #24 / ADR-0004 and #34 / ADR-0007)

## Context

Account deletion (`deleteAccount` in `server/deletion.ts`, ADR-0004) removes every row a user
owns and then the sign-in user. Nothing is left. Someone can sign up, use the free daily
allowance, delete the account and sign up again with the same email, and nobody can see it
happened. Each cycle also eats into `TANDEM_GLOBAL_DAILY_TOKENS` (`server/bedrock.ts`), the
cap every other user shares.

The owner asked on 2026-12-19: "Can we keep track of deletions in case there's a fraudulent
activity that needs investigation?", then approved the shape below on #42. Owner decision #43
(2026-12-19): **do nothing at sign-up for now.** The record is written and never acted on
automatically.

There are no live users yet, so no abuse has been seen. The need is argued from how the
allowance is designed, not from evidence.

## Options considered

| Option | Matches a returning email? | Personal data kept | Verdict |
|---|---|---|---|
| **Keyed HMAC of the normalised email, plus sign-up date, deletion date and usage totals** | Yes, with the key | A pseudonymised identifier and four facts | **Chosen** |
| Keep the plain email | Yes | The address itself, readable by anyone with database access | Rejected: more than the purpose needs |
| Unkeyed SHA-256 of the email | Yes | A hash anyone can reverse by hashing a list of emails | Rejected: barely better than the plain email |
| IP address or device fingerprint | Partly | More, and a fingerprint brings in PECR / ePrivacy device-storage rules | Rejected |
| Do nothing | No | None | Rejected by the owner |

## Decision

**What is kept.** One row per deleted account in `tandem.deletion_records`
(`migrations/20261219160000_deletion_records.sql`):

| Column | Value |
|---|---|
| `email_hash` | HMAC-SHA256 (hex) of the email, trimmed, lower-cased, and with any `+tag` cut from the local part, keyed by env var `TANDEM_EMAIL_HASH_KEY`. `emailHash()` in `server/deletion.ts`. |
| `signed_up` | `timestamptz`, the auth user's `createdAt` from `admin.getUser`. |
| `deleted` | `date`, today in UTC. The 12-month clock runs from it. |
| `tokens_used` | `bigint`, the sum of the user's `tandem.usage.tokens`. |
| `days_used` | `int`, the number of the user's `tandem.usage` rows. |

The primary key is `(email_hash, signed_up)`. A retry of the same deletion adds nothing
(`on conflict do nothing`); a second account with the same email adds a second row. An index on
`deleted` serves the purge. RLS is on, like every other table.

**Not kept:** content, IP addresses, display name, user id, session or sign-in data. "Former
member" turns (#23 B1) are not linked to the record: the record holds no user id.

**Holds.** `tandem.holds (email_hash text primary key, since date not null)`, where `since`
defaults to today in UTC like `deleted`. RLS on. A hold is keyed by email hash, so one hold covers that email's past records and its
live account.

**How it is written.** Inside `deleteAccount`, which both the route (#25) and the inactivity
sweep (#29) call:

1. If `TANDEM_EMAIL_HASH_KEY` is unset or blank, there is nothing to record: one log line
   (`Tandem deletion record skipped: no TANDEM_EMAIL_HASH_KEY`), no call to the auth service,
   and the deletion goes ahead. Otherwise `admin.getUser({ id: owner })` before anything is
   deleted.
   - `404 USER_NOT_FOUND`: no record (nothing to hash); the deletion goes ahead. This is the
     normal path for a retry after `auth_failed`.
   - Any other error, or a throw: `deleteAccount` throws and nothing is deleted. The route
     returns its 500; the sweep counts the user as failed and retries next run.
   - No email, or a missing or unparseable `createdAt`: no record.
     One log line without ids (`Tandem deletion record skipped: <reason>`), and the deletion
     goes ahead.
2. The insert is the first statement in the same `db.atomic` transaction as the deletes, so it
   sums `usage` before the `usage` delete. A record cannot exist without its deletion, and a
   deletion with a key and a readable user cannot happen without its record.
3. `deleteAccount` never deletes from `deletion_records` or `holds`. Neither has an `owner`
   column, so the every-owner-table test in `tests/account-deletion.test.mjs` leaves them out
   by construction.

**Retention.** `purgeDeletionRecords(db)` deletes rows with
`deleted < today (UTC) - 12 months` whose `email_hash` is not in `holds`. A record exactly
12 months old is kept; one a day older goes. The daily sweep (#29) calls it.

**Holds and deletion.**
- Held records are skipped by the purge. After the hold is cleared, the next daily run removes
  any older than 12 months.
- `deleteAccount(db, owner, admin, { skipHeld: true })` returns `'held'` and deletes nothing
  when the user's hash is held. Only the inactivity sweep (#29) passes `skipHeld`.
- A user who deletes their own account while held **is still deleted** (default
  `skipHeld: false`). Their record is written and kept while the hold lasts. Refusing an
  erasure request (GDPR Art 17(3)(e), legal claims) is an owner and legal decision, not built.

## Why

- **Keyed hash.** It matches a returning email without storing the address. Without the key, a
  database dump can't be checked against a list of emails. The key is the main safeguard, so it
  lives only in the environment, never in the database, logs or repo.
- **Normalisation.** Unicode NFC first, so an accented letter typed as one code point or as a
  letter plus a combining accent hashes the same. Case and surrounding spaces don't change who
  the address belongs to, and `+tag` is the cheapest way to make "a new" address at most
  providers. A local part that starts with `+` is kept whole, so it can't collapse to
  `@domain` and match every such address there. The key is trimmed where it is read (the
  deletion and the `hash` command), so a trailing newline from however the secret was set
  can't make the server's hashes differ from the owner's. Dots in Gmail local
  parts are not removed: that rule is Gmail-only, and applying it to every domain would merge
  different people.
- **In `deleteAccount`, not the route.** Both callers (route #25, sweep #29) go through it, so
  both record, and the record joins the same transaction as the deletes. A record written in
  the route would miss sweep deletions, and one written outside the transaction could exist
  for a deletion that rolled back.
- **A config fault never blocks erasure.** Erasure is a legal right; the record is not. So a
  missing key or a missing email only skips the record. An auth error other than "not found"
  does block, because then we don't know whether there is an email to record, and the caller
  can retry safely.
- **12 months.** Long enough to see repeat cycles across a year, short enough that the record
  is not a permanent list. It is a guess with no data behind it (see Context); revisit it once
  there is data.
- **Holds by email hash.** An investigation is about a person, not a single account, so one
  hold covers every record and the live account for that email.

## Cost

- One extra `GET /auth/admin/get-user` per deletion, SigV4-signed like `deleteUser`. Deletion
  is rare, so this is not on any hot path.
- One extra `insert ... select` over the user's `usage` rows (one per active day) in the
  deletion transaction. With `skipHeld`, one primary-key lookup on `holds` first.
- `deletion_records` grows by one row per deleted account and is cut to 12 months by the purge.
  The purge uses the index on `deleted`.
- **Not done:** a timeout on the `getUser` call. #25 was to add one for `deleteUser`; it has
  not merged, and there is none on either call today. A hung auth service would hang the
  route's request. `createServerAdmin` takes a custom `fetch`, so one `AbortSignal.timeout` in `authAdmin()`
  covers both calls; #25 owns that.

## Consequences

- Good: a returning email can be matched against past deletions, for both self-service and
  inactivity deletions.
- Good: no plain email, user id or content survives deletion.
- Bad, and accepted: a hash is still personal data (below). It needs a notice, a lawful basis,
  rights handling and retention, like any other.
- Bad, and accepted: if `TANDEM_EMAIL_HASH_KEY` is not set in an environment, no records are
  written there, and the only signal is the log line. In production this is deliberate until
  the notice is live (see "Production ordering").
- Bad, and accepted: if the key is lost or rotated, old hashes no longer match new ones.
- Bad, and accepted: `skipHeld` finds a hold through the hash, so without the key (or when
  `getUser` finds no user) the sweep can't see a hold and deletes the account. The hold check
  is also a separate read before the deletion transaction, so a hold added in the same instant
  as a sweep deletion can miss it. Holds are rare and set by hand; check the record after
  setting one.
- Bad, and accepted: the migration has no down step. Rolling back means
  `drop table tandem.deletion_records, tandem.holds` and losing the records, which is what
  rolling back the feature means anyway.
- Follow-up work:
  - Owner: save and set `TANDEM_EMAIL_HASH_KEY` in preview, and in production only after the
    notice is live (below); the same production value goes to the sweep's Lambda (#30).
  - #29: call `purgeDeletionRecords(db)` in the daily sweep, and pass `{ skipHeld: true }`
    to `deleteAccount`.
  - #25: a timeout on the admin calls (see Cost); the route maps a thrown `deleteAccount` to
    its 500.
  - #20 / PR #27: the privacy notice text (below).
  - #31 (last visit): whichever of #31 and #42 merges second keeps both `last_visit` in
    `owned` and this change.

## Operating it

**Setting the key (owner, per environment; agents do not set secrets).** A secret can't be read
back once set: `aws amplifygen3 var get help` says a secret "is shown as ************; its
value cannot be revealed", and `var download` writes secrets with an empty value. The owner
needs the production key for every step below, so **save it before setting it**:

1. Generate one key per environment, e.g. `openssl rand -base64 32`, and save each in a
   password manager (or another store outside AWS that only the owner can open) as
   "Tandem TANDEM_EMAIL_HASH_KEY preview" and "... production". Use a different value for each.
2. Set each from the saved value, typed or pasted at a hidden prompt, with no trailing newline:

   ```
   read -rs K && printf %s "$K" | aws amplifygen3 var set TANDEM_EMAIL_HASH_KEY --secret --env preview; unset K
   read -rs K && printf %s "$K" | aws amplifygen3 var set TANDEM_EMAIL_HASH_KEY --secret --env production; unset K
   ```

   (`var set help`: with `--secret` the value "is read from a hidden prompt, or from standard
   input when piped". The server trims the key anyway.)
3. The sweep's Lambda (#30) gets **the same saved production value**, set the same way when
   #30 is built.

Scope stays `ALL`: `BACKEND` reaches only the auth backend, not the Node server.

**Production ordering.** The production key is **not set until the privacy notice (#20 /
PR #27) is live** with the purpose, the legitimate interest, the 12 months, that held records
can be kept longer, and a separate right-to-object statement (Art 21(4)). Until then no
production deletion writes a record (no key means no record, tested), so the processing the
notice must describe does not happen. The owner accepts this ordering in writing on PR #85.
Production is publicly reachable, so this ordering is what keeps it compliant. Preview may get
its key earlier: only test accounts are deleted there.

**Never rotate the key casually:** after a rotation, hashes of returning emails no longer match records made
with the old key. If it must change (a leak), accept that older records stop matching, or keep
the old key to hash lookups against older records until they age out.

**Getting the hash for an email.** Paste the saved key at the hidden prompt, so it stays out
of shell history:

```
read -rs TANDEM_EMAIL_HASH_KEY && export TANDEM_EMAIL_HASH_KEY
read -r EMAIL
node server/deletion.ts hash "$EMAIL"
unset TANDEM_EMAIL_HASH_KEY EMAIL
```

It prints the hex hash used below as `<hash>`. Run against production with the production key.
Run the SQL with `aws amplifygen3 db query --env production "<sql>"`.

1. Hold: `insert into tandem.holds (email_hash) values ('<hash>') on conflict do nothing`
2. Clear: `delete from tandem.holds where email_hash = '<hash>'`
3. Look up (an investigation, or the person's access request):
   `select signed_up, deleted, tokens_used, days_used from tandem.deletion_records where email_hash = '<hash>'`
4. Honour an objection (Art 21) or an erasure request:
   `delete from tandem.deletion_records where email_hash = '<hash>'` and
   `delete from tandem.holds where email_hash = '<hash>'`, unless the owner records compelling
   legitimate grounds or a legal claim.

## Security and UK compliance impact

Not legal advice. Full UK, EU and US checks are in the PR.

- **The hash is personal data.** GDPR recital 26: pseudonymised data that "could be attributed
  to a natural person by the use of additional information" is information about an
  identifiable person. Tandem holds the key, so given an email it can find that person's
  records. Every duty applies: lawful basis, notice, retention, rights, security.
- **Lawful basis: legitimate interests (UK GDPR and GDPR Art 6(1)(f)).** Assessment, in the
  ICO's three parts:
  - *Purpose.* Detect repeat sign-up and delete cycles that drain the free allowance and the
    shared global cap. Recital 47: "processing of personal data strictly necessary for the
    purposes of preventing fraud also constitutes a legitimate interest".
  - *Necessity.* Without a record, deletion removes every trace. This is the least intrusive
    option that still matches a returning email (see Options): no plain email, IP or
    fingerprint; four facts; 12 months. **Weak point:** no abuse has been seen yet. The owner
    should review necessity and the 12 months once there is data.
  - *Balancing.* People who delete expect everything to go, so the notice must say this record
    is kept. The impact is low: the hash can't be read back without the key, there is no
    content, and nothing is decided automatically about anyone (#43: nothing happens at
    sign-up). Using the record to block or limit sign-ups would need a new assessment.
- **Notice (#20, PR #27 owns `public/privacy.html`).** Must name the purpose, the legitimate
  interest, the 12 months, that held records can be kept longer during an investigation, and
  the right to object, stated clearly and separately (Art 21(4)).
- **Right to object (Art 21).** By email to the privacy contact (#19); step 4 above.
- **Security.** The key is the main safeguard: environment only, `--secret`, never logged. The
  skip log line has no user id or email (tested). `deletion_records` and `holds` have RLS on and
  no API route reads them.
- **US.** Cal. Civ. Code §1798.105(d)(2) lets a business keep data a deletion request covers
  where "reasonably necessary and proportionate" to "help to ensure security and integrity",
  which §1798.140(ac)(2) defines to include resisting "malicious, deceptive, fraudulent, or
  illegal actions" (CPPA statute PDF, cppa.ca.gov/regulations/pdf/ccpa_statute.pdf, read
  2026-12-19).
- **Cookies:** no change.

## How we will know it was right

- `tests/deletion-record.test.mjs`: one record with the right hash, dates and totals and no
  other columns; no email or user id anywhere in `tandem` afterwards; one record after a retry;
  two records for two accounts with one email; hash normalisation (case, spaces, `+tag`, NFC,
  a leading `+`) and key dependence; a key with a trailing newline hashes like the trimmed key;
  no `getUser` call without a key; the
  `getUser` not-found, error and throw paths; the skip paths and their id-free log line; reruns
  never remove a record; the 12-month boundary and holds in the purge; `skipHeld`; the
  `hash` command.
- Dropping the hold check from the purge, the `skipHeld` check, the `+tag` strip, the record
  insert, the conflict clause, or treating every 404 as "not found", each fails a test.
- After launch: count records per hash. Revisit the 12 months, and whether the record is needed
  at all, after the first year or once #43 is decided.
