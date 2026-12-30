import { createHmac } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { createServerAdmin, type ServerAdmin } from '@aws-amplifygen3/auth-js/server'
import type { Database } from './database.ts'

// Every table with an owner column. There are no foreign keys, so nothing cascades:
// a new table that stores an owner must be added here (the test fails until it is).
// Never deleted_users: #25 writes that tombstone just before this runs, and it must outlive the
// data (ADR-0007).
const owned = [
  'sessions',
  'turns',
  'versions',
  'draft_images',
  'accounts',
  'challenges',
  'usage',
  'account_usage',
  'invites',
  'members',
  'public_pages',
  'public_documents',
  'locks',
  'last_visit',
]
// Not a user id: the client shows a turn whose byId is not the reader's under its `by` name.
const anonymous = JSON.stringify({ by: 'Former member', byId: 'former-member' })

// Signed with the server's AWS credentials (the same default chain db-js uses). See ADR-0004.
export const authAdmin = () => createServerAdmin({
    baseUrl: process.env.AMPLIFY_BACKEND_URL + '/auth',
    fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10000) }),
  })

// HMAC-SHA256 of the email, in Unicode NFC, trimmed, lower-cased and without a +tag, so a
// returning address matches without being stored (ADR-0009).
export function emailHash(email: string, key: string) {
  const address = email.normalize('NFC').trim().toLowerCase()
  const at = address.lastIndexOf('@')
  const local = address.slice(0, Math.max(at, 0))
  // A local part that starts with '+' is kept whole, so it can't collapse to '@domain'.
  const normal = at < 0 ? address : (local.split('+')[0] || local) + address.slice(at)
  return createHmac('sha256', key).update(normal).digest('hex')
}

// Trimmed, so a trailing newline from however the secret was set can't split the hashes.
const hashKey = () => process.env.TANDEM_EMAIL_HASH_KEY?.trim() ?? ''

// Deletes the user's data, then their sign-in user. Safe to call again after any failure:
// the data step is one transaction, and an auth user that is already gone counts as deleted.
// Throws when reading the sign-in user or the data step fails (nothing changed); 'auth_failed'
// means the data is gone. 'held' (only with skipHeld, for the inactivity sweep) deletes nothing.
export async function deleteAccount(
  db: Database,
  owner: string,
  admin: Pick<ServerAdmin, 'deleteUser' | 'getUser'> = authAdmin(),
  { skipHeld = false } = {},
): Promise<'deleted' | 'auth_failed' | 'held'> {
  // identify() returns owner '' for anonymous requests; never run the deletes with it.
  if (!owner) throw new Error('deleteAccount needs a signed-in owner')
  const record = await deletionRecord(owner, admin)
  if (skipHeld && record) {
    const [held] = await db.atomic([sql`select 1 from tandem.holds where email_hash=${record.hash}`])
    if (held.length) return 'held'
  }
  await db.atomic([
    // Every save and file delete locks its session. So one that is running ends first, and one that
    // comes later finds the person gone. Without this it could write their name back. Sessions they
    // have left count too, if a message there names them.
    sql`select owner,id from tandem.sessions s where owner=${owner}
      or exists (select 1 from tandem.members m where m.owner=s.owner and m.session=s.id and m.member=${owner})
      or exists (select 1 from tandem.turns t where t.owner=s.owner and t.session=s.id and position(${owner} in t.body)>0)
      order by owner,id for update`,
    // Before the usage delete, which it sums. Never delete from deletion_records or holds here.
    ...(record ? [record.insert] : []),
    // Owned sessions go whole, with collaborators' turns in them (#23 A1).
    ...owned.map((table) => sql`delete from ${sql.raw('tandem.' + table)} where owner=${owner}`),
    sql`delete from tandem.members where member=${owner}`,
    // A public page holds their first name and words, so it comes down. Its owner can publish again.
    ...['public_pages', 'public_documents'].map(
      (table) =>
        sql`delete from ${sql.raw('tandem.' + table)} p where exists (select 1 from tandem.turns t where t.owner=p.owner and t.session=p.session and t.body::jsonb->>'byId'=${owner})`,
    ),
    // Their turns in other people's sessions stay, without their name or id (#23 B1).
    // ponytail: parses every turn in the table; add an author column with an index if this gets slow.
    sql`update tandem.turns set body=(body::jsonb || ${anonymous}::jsonb)::text where body::jsonb->>'byId'=${owner}`,
  ])
  try {
    const { error } = await admin.deleteUser({ userId: owner })
    // A previous attempt already removed the user. Any other 404 (a wrong path, a proxy) is a failure.
    if (!error || (error.status === 404 && error.code === 'USER_NOT_FOUND')) return 'deleted'
    console.error('Tandem account deletion: sign-in user not deleted', error.status, error.code)
  } catch (error) {
    console.error('Tandem account deletion: sign-in user not deleted', (error as Error).name)
  }
  return 'auth_failed'
}

// The record is not a reason to refuse erasure: when it can't be made, say why (no ids) and
// let the deletion go ahead. Only an auth error we can't place stops the deletion (by throwing).
async function deletionRecord(owner: string, admin: Pick<ServerAdmin, 'getUser'>) {
  const key = hashKey()
  // Without a key there is nothing to record, so the auth service isn't asked.
  if (!key) return skipped('no TANDEM_EMAIL_HASH_KEY')
  const { data, error } = await admin.getUser({ id: owner })
  // Gone already (a retry after the auth step): no email to record, and the deletion goes ahead.
  if (error?.status === 404 && error.code === 'USER_NOT_FOUND') return null
  if (error)
    throw new Error(`Tandem account deletion: sign-in user not read (${error.status} ${error.code})`)
  const user = data.user
  // Sent to Postgres as ISO 8601: a date string JS reads but Postgres rejects would roll back
  // the whole deletion.
  const signedUp = new Date(user?.createdAt ?? '')
  if (!user?.email) return skipped('no email')
  if (Number.isNaN(signedUp.getTime())) return skipped('no sign-up date')
  const hash = emailHash(user.email, key)
  return {
    hash,
    insert: sql`insert into tandem.deletion_records(email_hash,signed_up,deleted,tokens_used,days_used)
      select ${hash}, ${signedUp.toISOString()}::timestamptz, (now() at time zone 'utc')::date, coalesce(sum(tokens),0), count(*)
      from tandem.usage where owner=${owner}
      on conflict (email_hash,signed_up) do nothing`,
  }
}

function skipped(reason: string) {
  console.warn('Tandem deletion record skipped:', reason)
  return null
}

// Deletion records older than 12 months go, unless their email is held. The daily sweep (#29)
// and each account deletion call this.
export async function purgeDeletionRecords(db: Database) {
  await db.atomic([
    sql`delete from tandem.deletion_records
      where deleted < (now() at time zone 'utc')::date - interval '12 months'
      and email_hash not in (select email_hash from tandem.holds)`,
  ])
}

// Hash an email for the hold and lookup SQL in ADR-0009, with the key from the environment:
// node server/deletion.ts hash <email>
// Checks argv too: once bundled into the server, import.meta.main is true for the server itself.
if (import.meta.main && process.argv[2] === 'hash') {
  const key = hashKey()
  if (!key || !process.argv[3]) {
    console.error('Usage: TANDEM_EMAIL_HASH_KEY=... node server/deletion.ts hash <email>')
    process.exitCode = 1
  } else console.log(emailHash(process.argv[3], key))
}
