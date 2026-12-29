import assert from 'node:assert/strict'
import test from 'node:test'
import { SIGN_IN_LIFETIME, sessionToken } from '../src/account.ts'

const DAY = SIGN_IN_LIFETIME
// The auth server's clock. Some tests mock the device clock separately.
const serverNow = Date.parse('2026-12-19T12:00:00Z')
const ago = (ms) => new Date(serverNow - ms).toISOString()
const jwt = (claims) =>
  'header.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.signature'

// Behaves like the auth server: tokens carry the server's iat, and once the
// current session is revoked, /auth/token answers 401 and the client returns no token.
function fakeAuth(sessions, current = sessions[0]?.token, options = {}) {
  const { listFails = false, claims = { iat: serverNow / 1000 }, revokeLost = false } = options
  const calls = []
  const revoked = new Set()
  return {
    calls,
    revoked,
    async listSessions() {
      calls.push('list')
      if (listFails) throw new TypeError('Failed to fetch')
      return { data: { sessions }, error: null }
    },
    async revokeSession({ token }) {
      calls.push('revoke ' + token)
      await null
      revoked.add(token)
      if (revokeLost) throw new TypeError('Failed to fetch')
      return { data: { success: true }, error: null }
    },
    async token() {
      calls.push('token')
      return !current || revoked.has(current)
        ? { data: null, error: { status: 401, code: 'UNAUTHORIZED' } }
        : { data: { token: claims === null ? 'not-a-jwt' : jwt(claims) }, error: null }
    },
  }
}

test('the lifetime is one day', () => {
  assert.equal(SIGN_IN_LIFETIME, 24 * 60 * 60 * 1000)
})

test('a sign-in exactly 24 hours old is revoked and no token is returned', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(DAY) }])
  assert.equal(await sessionToken(auth), '')
  assert.deepEqual(auth.calls, ['token', 'list', 'revoke a', 'token'])
})

test('a sign-in one minute short of 24 hours is kept', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(DAY - 60000) }])
  assert.match(await sessionToken(auth), /^header\./)
  assert.deepEqual(auth.calls, ['token', 'list'])
})

test('only the stale sign-ins among several are revoked', async () => {
  const auth = fakeAuth(
    [
      { token: 'current', createdAt: ago(60 * 60000) },
      { token: 'old-laptop', createdAt: ago(3 * DAY) },
      { token: 'phone', createdAt: ago(DAY - 1) },
      { token: 'old-phone', createdAt: ago(DAY + 1) },
    ],
    'current',
  )
  assert.match(await sessionToken(auth), /^header\./)
  assert.deepEqual([...auth.revoked], ['old-laptop', 'old-phone'])
})

test('a device clock a day fast keeps a fresh sign-in', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: serverNow + DAY + 60 * 60000 })
  const auth = fakeAuth([{ token: 'a', createdAt: ago(60000) }])
  assert.match(await sessionToken(auth), /^header\./)
  assert.equal(auth.revoked.size, 0)
})

test('a device clock a day slow still ends a day-old sign-in', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: serverNow - DAY - 60 * 60000 })
  const auth = fakeAuth([{ token: 'a', createdAt: ago(DAY) }])
  assert.equal(await sessionToken(auth), '')
  assert.deepEqual([...auth.revoked], ['a'])
})

test('a token without iat revokes nothing', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(2 * DAY) }], 'a', { claims: { sub: 'u' } })
  assert.match(await sessionToken(auth), /^header\./)
  assert.equal(auth.revoked.size, 0)
})

test('a token that cannot be decoded revokes nothing', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(2 * DAY) }], 'a', { claims: null })
  assert.equal(await sessionToken(auth), 'not-a-jwt')
  assert.equal(auth.revoked.size, 0)
})

test('a failed session list revokes nothing and keeps the user signed in', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(2 * DAY) }], 'a', { listFails: true })
  assert.match(await sessionToken(auth), /^header\./)
  assert.deepEqual(auth.calls, ['token', 'list'])
})

test('a revoke whose response is lost still returns no token', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(DAY) }], 'a', { revokeLost: true })
  assert.equal(await sessionToken(auth), '')
  assert.deepEqual(auth.calls, ['token', 'list', 'revoke a', 'token'])
})

test('a signed-out user gets no token and no session list', async () => {
  const auth = fakeAuth([], undefined)
  assert.equal(await sessionToken(auth), '')
  assert.deepEqual(auth.calls, ['token'])
})
