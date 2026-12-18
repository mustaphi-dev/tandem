import { createRemoteJWKSet, errors, jwtVerify } from 'jose'
export type Identity = { owner: string; display: string }
const anonymous: Identity = { owner: '', display: '' }
// Read-only requests from <img> tags cannot send headers, so the client mirrors
// its short-lived token into a tandem_token cookie scoped to /api. Writes require the header.
export function identifier(
  backendUrl = process.env.AMPLIFY_BACKEND_URL || '',
  publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
) {
  if (!backendUrl) return async () => anonymous
  const base = backendUrl.replace(/\/+$/, '')
  // Use the same branch key as Amplify's auth client. User credentials stay on this server.
  const keys = createRemoteJWKSet(new URL(base + '/auth/jwks'), {
    headers: publishableKey ? { apikey: publishableKey } : undefined,
  })
  return async function identify(request: Request): Promise<Identity> {
    const header = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '')?.[1]
    const cookie =
      request.method === 'GET'
        ? /(?:^|;\s*)tandem_token=([^;]+)/.exec(request.headers.get('cookie') || '')?.[1]
        : undefined
    const token = header || cookie
    if (!token) return anonymous
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer: [base, base + '/'],
        audience: [base, base + '/'],
      })
      if (typeof payload.sub !== 'string' || payload.role !== 'authenticated') return anonymous
      const name = typeof payload.name === 'string' ? payload.name.trim() : ''
      const email = typeof payload.email === 'string' ? payload.email : ''
      return { owner: payload.sub, display: name || email.split('@')[0] || 'My workspace' }
    } catch (error) {
      // Network and key-service failures do not invalidate a user's session.
      if (
        !(error instanceof errors.JOSEError) ||
        error.code === 'ERR_JOSE_GENERIC' ||
        error instanceof errors.JWKSTimeout ||
        error instanceof errors.JWKSInvalid
      ) {
        throw error
      }
      return anonymous
    }
  }
}
