import { sql } from 'drizzle-orm'
import type { Database } from './database.ts'
// Sign-in JWTs are verified locally and last about 15 minutes, so for a day after an account
// is deleted the API refuses its id. Older tombstones carry no meaning (ADR-0007).
const keep = 24 * 60 * 60 * 1000
// Call before deleting any data, so a token still open in another tab cannot write it back.
export async function markDeleted(db: Database, owner: string, now: number) {
  if (!owner) throw new Error('owner required')
  await db.atomic([
    sql`delete from tandem.deleted_users where deleted < ${now - keep}`,
    sql`insert into tandem.deleted_users (owner, deleted) values (${owner}, ${now})
        on conflict (owner) do update set deleted = greatest(tandem.deleted_users.deleted, excluded.deleted)`,
  ])
}
const deleted = (owner: string, now: number) =>
  sql`select 1 from tandem.deleted_users where owner = ${owner} and deleted > ${now - keep}`
export async function isDeleted(db: Database, owner: string, now: number) {
  const [[row]] = await db.atomic([deleted(owner, now)])
  return !!row
}
/** For a write that can finish after its request was let in, such as a reply's usage. */
export const notDeleted = (owner: string) => sql`not exists (${deleted(owner, Date.now())})`
