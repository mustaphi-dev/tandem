import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { sql } from 'drizzle-orm'
import type { Database } from './database.ts'

export const pinFormat = /^\d{4}$/
export const maxTries = 5
export const holdFor = 15 * 60_000
// As long as a sign-in lasts. The page forgets the key much sooner, when it locks again.
const keyLife = 24 * 60 * 60_000

const derive = promisify(scrypt) as (pin: string, salt: string, size: number) => Promise<Buffer>
const hashOf = async (pin: string, salt: string) => (await derive(pin, salt, 32)).toString('base64url')
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

// Signed with the stored hash, so a new PIN ends every key made with the old one.
const sign = (hash: string, owner: string, ends: number) =>
  ends +
  '.' +
  createHmac('sha256', hash)
    .update(owner + '.' + ends)
    .digest('base64url')

export async function lockState(db: Database, owner: string) {
  const [[pin], [count]] = await db.atomic([
    sql`select 1 from tandem.locks where owner=${owner}`,
    sql`select count(*)::int as total from tandem.sessions where owner=${owner} and locked and metadata is not null`,
  ])
  return { pin: !!pin, count: Number(count.total) }
}

/** Whether `key` came from entering this person's current PIN. */
export async function holdsKey(db: Database, owner: string, key = '') {
  const ends = Number(key.split('.')[0])
  if (!(ends > Date.now())) return false
  const [[row]] = await db.atomic([sql`select hash from tandem.locks where owner=${owner}`])
  return !!row && same(key, sign(String(row.hash), owner, ends))
}

/** Checks a PIN and returns a key. After five wrong ones, none is checked for 15 minutes. */
export async function enterPin(db: Database, owner: string, pin: string) {
  const now = Date.now()
  // Counted before the check and in one statement, so parallel guesses can't go past the limit.
  const [[row], [held]] = await db.atomic([
    sql`update tandem.locks set tries=(case when until>0 then 1 else tries+1 end), until=(case when until=0 and tries+1>=${maxTries}::int then ${now + holdFor}::bigint else 0 end) where owner=${owner} and until<=${now}::bigint returning salt,hash,tries`,
    sql`select until from tandem.locks where owner=${owner}`,
  ])
  if (!held) return { error: 'none' as const }
  if (!row) return { error: 'held' as const, until: Number(held.until) }
  if (!same(await hashOf(pin, String(row.salt)), String(row.hash)))
    return Number(held.until) > now
      ? { error: 'held' as const, until: Number(held.until) }
      : { error: 'wrong' as const, left: maxTries - Number(row.tries) }
  await db.atomic([sql`update tandem.locks set tries=0, until=0 where owner=${owner}`])
  return { key: sign(String(row.hash), owner, now + keyLife) }
}

/** Sets the first PIN, or replaces one when `replace` says the person has proved who they are. */
export async function setPin(db: Database, owner: string, pin: string, replace: boolean) {
  const salt = randomBytes(16).toString('base64url')
  const hash = await hashOf(pin, salt)
  const [rows] = await db.atomic([
    replace
      ? sql`insert into tandem.locks(owner,salt,hash) values (${owner},${salt},${hash}) on conflict (owner) do update set salt=excluded.salt, hash=excluded.hash, tries=0, until=0 returning owner`
      : sql`insert into tandem.locks(owner,salt,hash) values (${owner},${salt},${hash}) on conflict do nothing returning owner`,
  ])
  return rows.length ? { key: sign(hash, owner, Date.now() + keyLife) } : null
}

export async function isLocked(db: Database, owner: string, session: string) {
  const [rows] = await db.atomic([
    sql`select 1 from tandem.sessions where owner=${owner} and id=${session} and locked`,
  ])
  return rows.length > 0
}

/** Locks a session only its owner can open. One that is shared or public stays as it is. */
export async function lockSession(db: Database, owner: string, session: string) {
  const [rows] = await db.atomic([
    sql`update tandem.sessions s set locked=true where owner=${owner} and id=${session} and metadata is not null
      and exists (select 1 from tandem.locks where owner=${owner})
      and not exists (select 1 from tandem.invites where owner=s.owner and session=s.id)
      and not exists (select 1 from tandem.members where owner=s.owner and session=s.id)
      and not exists (select 1 from tandem.public_pages where owner=s.owner and session=s.id)
      and not exists (select 1 from tandem.public_documents where owner=s.owner and session=s.id) returning id`,
  ])
  return rows.length > 0
}
export async function unlockSession(db: Database, owner: string, session: string) {
  await db.atomic([sql`update tandem.sessions set locked=false where owner=${owner} and id=${session}`])
}

/** Whether this email and password sign in to this person's own account. */
export async function ownsAccount(owner: string, email: string, password: string) {
  const { auth } = createClient(
    process.env.AMPLIFY_BACKEND_URL || '',
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || '',
  )
  const { data, error } = await auth.signIn.email({ email, password })
  // The sign-in was only a check. If ending it fails, it still runs out within a day.
  if (data) await Promise.resolve(auth.signOut()).catch(() => {})
  if (error && !(error.status && error.status < 500)) throw new Error('Sign-in service unavailable')
  if (error?.status === 429) return 'busy' as const
  return !!data?.user && data.user.id === owner
}
