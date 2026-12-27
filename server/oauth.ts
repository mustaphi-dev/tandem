import { and, eq, gt, lte } from 'drizzle-orm'
import { accounts, challenges, type Database } from './database.ts'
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
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(verifier))
  const url = new URL('https://openrouter.ai/auth')
  url.search = new URLSearchParams({
    callback_url: callback,
    code_challenge_method: 'S256',
    code_challenge: urlSafe(new Uint8Array(hash)),
    state,
    limit: '10',
    expiration: 'never',
    key_label: 'Tandem',
  }).toString()
  return url.href
}
export async function start(db: Database, owner: string, account: string, origin: string) {
  const verifier = urlSafe(crypto.getRandomValues(new Uint8Array(48))),
    state = crypto.randomUUID()
  await db.orm.delete(challenges).where(lte(challenges.expires, Date.now()))
  await db.orm
    .insert(challenges)
    .values({ owner, account, state, verifier, expires: Date.now() + 300000 })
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
  const [row] = await db.orm
    .delete(challenges)
    .where(
      and(eq(challenges.owner, owner), eq(challenges.state, state), gt(challenges.expires, Date.now())),
    )
    .returning()
  if (!row || !code) throw new SignInError('Invalid or expired state')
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
  const id = row.account,
    iv = encode(crypto.getRandomValues(new Uint8Array(12)))
  const { key, algorithm } = await cipher(secret, owner, id, iv)
  const sealed =
    iv + '.' + encode(new Uint8Array(await crypto.subtle.encrypt(algorithm, key, encoder.encode(raw))))
  await db.orm
    .insert(accounts)
    .values({ owner, id, sealed })
    .onConflictDoUpdate({ target: [accounts.owner, accounts.id], set: { sealed } })
  return id
}
const where = (owner: string, id: string) => and(eq(accounts.owner, owner), eq(accounts.id, id))
export async function loadKey(db: Database, owner: string, id: string, secret: string) {
  const [row] = await db.orm.select().from(accounts).where(where(owner, id))
  if (!row) return
  const [iv, data] = row.sealed.split('.')
  const { key, algorithm } = await cipher(secret, owner, id, iv)
  return {
    value: new TextDecoder().decode(await crypto.subtle.decrypt(algorithm, key, decode(data))),
    sealed: row.sealed,
  }
}
export async function unlink(db: Database, owner: string, id: string, old?: string) {
  await db.orm.delete(accounts).where(and(where(owner, id), old ? eq(accounts.sealed, old) : undefined))
}
