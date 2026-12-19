import assert from 'node:assert/strict'
import test from 'node:test'
import { SIGN_IN_LIFETIME, sessionToken } from '../src/account.ts'

const now = Date.parse('2026-12-19T12:00:00Z')
const ago = (ms) => new Date(now - ms).toISOString()

// Behaves like the auth server: once the current session is revoked,
// /auth/token answers 401 and the client returns no token.
function fakeAuth(sessions, current = sessions[0]?.token, { listFails = false } = {}) {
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
      revoked.add(token)
      return { data: { success: true }, error: null }
    },
    async token() {
      calls.push('token')
      return revoked.has(current)
        ? { data: null, error: { status: 401, code: 'UNAUTHORIZED' } }
        : { data: { token: 'jwt-' + current }, error: null }
    },
  }
}

test('the lifetime is one day', () => {
  assert.equal(SIGN_IN_LIFETIME, 24 * 60 * 60 * 1000)
})

test('a sign-in exactly 24 hours old is revoked and no token is returned', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(SIGN_IN_LIFETIME) }])
  assert.equal(await sessionToken(auth, now), '')
  assert.deepEqual(auth.calls, ['list', 'revoke a', 'token'])
})

test('a sign-in one minute short of 24 hours is kept', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(SIGN_IN_LIFETIME - 60000) }])
  assert.equal(await sessionToken(auth, now), 'jwt-a')
  assert.deepEqual(auth.calls, ['list', 'token'])
})

test('only the stale sign-ins among several are revoked', async () => {
  const auth = fakeAuth(
    [
      { token: 'current', createdAt: ago(60 * 60000) },
      { token: 'old-laptop', createdAt: ago(3 * SIGN_IN_LIFETIME) },
      { token: 'phone', createdAt: ago(SIGN_IN_LIFETIME - 1) },
      { token: 'old-phone', createdAt: ago(SIGN_IN_LIFETIME + 1) },
    ],
    'current',
  )
  assert.equal(await sessionToken(auth, now), 'jwt-current')
  assert.deepEqual([...auth.revoked], ['old-laptop', 'old-phone'])
})

test('a failed session list revokes nothing and keeps the user signed in', async () => {
  const auth = fakeAuth([{ token: 'a', createdAt: ago(2 * SIGN_IN_LIFETIME) }], 'a', {
    listFails: true,
  })
  assert.equal(await sessionToken(auth, now), 'jwt-a')
  assert.deepEqual(auth.calls, ['list', 'token'])
})

test('a refused session list (auth error result) revokes nothing', async () => {
  const auth = fakeAuth([], 'a')
  auth.listSessions = async () => ({ data: { sessions: [] }, error: { status: 503 } })
  assert.equal(await sessionToken(auth, now), 'jwt-a')
  assert.equal(auth.revoked.size, 0)
})
