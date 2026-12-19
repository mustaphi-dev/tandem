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
  'invites',
  'members',
]
// Not a user id: the client shows a turn whose byId is not the reader's under its `by` name.
const anonymous = JSON.stringify({ by: 'Former member', byId: 'former-member' })

// Signed with the server's AWS credentials (the same default chain db-js uses). See ADR-0004.
export const authAdmin = () =>
  createServerAdmin({ baseUrl: process.env.AMPLIFY_BACKEND_URL + '/auth' })

// Deletes the user's data, then their sign-in user. Safe to call again after any failure:
// the data step is one transaction, and an auth user that is already gone counts as deleted.
// Throws when the data step fails (nothing changed); 'auth_failed' means the data is gone.
export async function deleteAccount(
  db: Database,
  owner: string,
  admin: Pick<ServerAdmin, 'deleteUser'> = authAdmin(),
): Promise<'deleted' | 'auth_failed'> {
  // identify() returns owner '' for anonymous requests; never run the deletes with it.
  if (!owner) throw new Error('deleteAccount needs a signed-in owner')
  await db.atomic([
    // Owned sessions go whole, with collaborators' turns in them (#23 A1).
    ...owned.map((table) => sql`delete from ${sql.raw('tandem.' + table)} where owner=${owner}`),
    sql`delete from tandem.members where member=${owner}`,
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
