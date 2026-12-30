import { and, eq, gt, lte, sql } from 'drizzle-orm'
import { accounts, challenges, type Database } from './database.ts'
import { notDeleted } from './tombstone.ts'
const encoder = new TextEncoder()
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const decode = (value: string) => Uint8Array.from(atob(value), (s) => s.charCodeAt(0))
/** Whether TANDEM_KEY can seal keys: 32 random bytes in base64. */
export const usableSecret = (secret: string) => /^[A-Za-z0-9+/]{43}=$/.test(secret.trim())
/** A failure whose message is ours, so it is safe to log. */
export class SignInError extends Error {}
const urlSafe = (bytes: Uint8Array) =>
  encode(bytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
export async function authorization(callback: string, verifier: string, state: string) {
  const url = new URL('https://openrouter.ai/auth')
  url.search = new URLSearchParams({
    callback_url: callback,
    code_challenge_method: 'S256',
    code_challenge: await codeChallenge(verifier),
    state,
    limit: '10',
    expiration: 'never',
    key_label: 'Tandem',
  }).toString()
  return url.href
}
/** Remembers a sign-in for 5 minutes. `verifier` is whatever its return needs. */
export async function remember(db: Database, owner: string, account: string, verifier: string) {
  const state = crypto.randomUUID()
  await db.orm.delete(challenges).where(lte(challenges.expires, Date.now()))
  await db.orm
    .insert(challenges)
    .values({ owner, account, state, verifier, expires: Date.now() + 300000 })
  return state
}
/** Takes a remembered sign-in back, once. Tool sign-ins and OpenRouter's can't stand in for each other. */
export async function recall(db: Database, owner: string, state: string, tool: boolean) {
  const [row] = await db.orm
    .delete(challenges)
    .where(
      and(eq(challenges.owner, owner), eq(challenges.state, state), gt(challenges.expires, Date.now())),
    )
    .returning()
  if (!row || row.account.startsWith('tool:') !== tool) throw new SignInError('Invalid or expired state')
  return row
}
export const newVerifier = () => urlSafe(crypto.getRandomValues(new Uint8Array(48)))
export const codeChallenge = async (verifier: string) =>
  urlSafe(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))))
export async function start(db: Database, owner: string, account: string, origin: string) {
  const verifier = newVerifier(),
    state = await remember(db, owner, account, verifier)
  return authorization(origin + '/api/oauth/callback', verifier, state)
}
async function cipher(secret: string, owner: string, id: string, iv: string) {
  const key = await crypto.subtle.importKey('raw', decode(secret), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
  return {
    key,
    algorithm: {
      name: 'AES-GCM',
      iv: decode(iv),
      additionalData: encoder.encode(JSON.stringify([owner, id])),
    },
  }
}
export async function finish(db: Database, owner: string, secret: string, code: string, state: string) {
  const row = await recall(db, owner, state, false)
  if (!code) throw new SignInError('Invalid or expired state')
  const response = await fetch('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: row.verifier, code_challenge_method: 'S256' }),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new SignInError('Exchange failed ' + response.status)
  const { key: raw } = (await response.json()) as { key: string }
  if (!raw || typeof raw !== 'string') throw new SignInError('No key')
  if (!(await saveKey(db, owner, row.account, secret, raw))) throw new SignInError('Account deleted')
  return row.account
}
/**
 * Stores a key and returns it sealed. With `old`, only that key is replaced: nothing is stored, and
 * nothing returned, when it was removed or replaced meanwhile. The same goes for a person whose
 * account was deleted meanwhile.
 */
export async function saveKey(
  db: Database,
  owner: string,
  id: string,
  secret: string,
  raw: string,
  old?: string,
) {
  const iv = encode(crypto.getRandomValues(new Uint8Array(12)))
  const { key, algorithm } = await cipher(secret, owner, id, iv)
  const sealed =
    iv + '.' + encode(new Uint8Array(await crypto.subtle.encrypt(algorithm, key, encoder.encode(raw))))
  if (old) {
    const mine = and(where(owner, id), eq(accounts.sealed, old))
    const [row] = await db.orm.update(accounts).set({ sealed }).where(mine).returning()
    return row?.sealed
  }
  const [[row]] = await db.atomic([
    sql`insert into tandem.accounts(owner,id,sealed) select ${owner}::text,${id}::text,${sealed}::text where ${notDeleted(owner)} on conflict (owner,id) do update set sealed=excluded.sealed returning sealed`,
  ])
  return row && sealed
}
const where = (owner: string, id: string) => and(eq(accounts.owner, owner), eq(accounts.id, id))
export async function loadKey(db: Database, owner: string, id: string, secret: string) {
  const [row] = await db.orm.select().from(accounts).where(where(owner, id))
  if (row) return { value: await unseal(owner, id, secret, row.sealed), sealed: row.sealed }
}
export async function unseal(owner: string, id: string, secret: string, sealed: string) {
  const [iv, data] = sealed.split('.')
  const { key, algorithm } = await cipher(secret, owner, id, iv)
  return new TextDecoder().decode(await crypto.subtle.decrypt(algorithm, key, decode(data)))
}
/** Removes a key and returns it, still sealed. */
export async function unlink(db: Database, owner: string, id: string, old?: string) {
  const only = and(where(owner, id), old ? eq(accounts.sealed, old) : undefined)
  const [row] = await db.orm.delete(accounts).where(only).returning()
  return row?.sealed
}
