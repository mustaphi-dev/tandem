import { createClient } from '@aws-amplifygen3/backend-client-js'
type Client = ReturnType<typeof createClient>
let client: Client | undefined
// Vite inlines both values; plain Node (the tests) has no import.meta.env.
const [url, key] = (() => {
  try {
    return [import.meta.env.AMPLIFY_BACKEND_URL, import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY]
  } catch {
    return ['', '']
  }
})()
// The session check precedes /api/workspace. A stalled identity service must also time out.
export const backend = () =>
  (client ??= createClient(url, key, {
    global: {
      fetch(input, init) {
        const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined)
        const limit = AbortSignal.timeout(20000)
        return globalThis.fetch(input, {
          ...init,
          signal: signal ? AbortSignal.any([signal, limit]) : limit,
        })
      },
    },
  }))
export type User = { id: string; email?: string; name?: string | null }
export async function currentUser(): Promise<User | null> {
  const { data, error } = await backend().auth.getSession()
  if (error && error.status !== 401) throw error
  return data?.session?.user || null
}
// A sign-in lasts one day from when it began, however much it is used (ADR-0008).
export const SIGN_IN_LIFETIME = 24 * 60 * 60000
type Auth = Pick<Client['auth'], 'listSessions' | 'revokeSession' | 'token'>
async function mint(auth: Auth) {
  const { data, error } = await auth.token()
  if (error && error.status !== 401) throw error
  return data?.token || ''
}
// Mints a JWT and revokes the user's sign-ins that are a day old. Age is measured
// against the token's iat, which the auth server sets, so a wrong device clock
// plays no part. Once the current sign-in is revoked, the re-mint returns ''.
export async function sessionToken(auth: Auth) {
  const token = await mint(auth)
  if (!token) return ''
  let revoked = false
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    // No iat gives NaN, and every age check below is then false: nothing is revoked.
    const now = JSON.parse(atob(payload)).iat * 1000
    const { data } = await auth.listSessions()
    for (const session of data.sessions)
      if (now - Date.parse(session.createdAt) >= SIGN_IN_LIFETIME) {
        revoked = true
        await auth.revokeSession({ token: session.token })
      }
  } catch {
    // A failed check must not sign anyone out. The next token refresh checks again.
  }
  return revoked ? mint(auth) : token
}
// The API verifies this 15-minute JWT on every request. Image requests cannot send
// a header, so the token is mirrored into a cookie only /api receives.
let cached = { token: '', until: 0 }
export async function accessToken() {
  if (!url) return ''
  if (Date.now() < cached.until) return cached.token
  const token = await sessionToken(backend().auth)
  cached = { token, until: token ? Date.now() + 12 * 60000 : 0 }
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = token
    ? `tandem_token=${token}; Path=/api; SameSite=Lax; Max-Age=900${secure}`
    : `tandem_token=; Path=/api; Max-Age=0${secure}`
  return token
}
export async function signOut() {
  cached = { token: '', until: 0 }
  document.cookie = 'tandem_token=; Path=/api; Max-Age=0'
  const { error } = await backend().auth.signOut()
  if (error && error.status !== 401) throw error
}
const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match an account.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account already uses this email. Sign in instead.',
  USER_ALREADY_EXISTS: 'An account already uses this email. Sign in instead.',
  PASSWORD_TOO_SHORT: 'Use at least 10 characters for your password.',
  PASSWORD_TOO_LONG: 'Use a shorter password.',
  INVALID_EMAIL: 'Enter a valid email address.',
  INVALID_TOKEN: 'This reset link has expired or was already used. Request a new one.',
  over_request_rate_limit: 'Too many attempts. Wait a minute and try again.',
}
export function describe(error?: { code?: string; status?: number } | null) {
  if (!error) return ''
  if (error.status === 0) return 'Tandem can’t reach the server. Check your connection and try again.'
  return messages[error.code || ''] || 'Something went wrong. Try again.'
}
