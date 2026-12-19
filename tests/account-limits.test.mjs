import test from 'node:test'
import assert from 'node:assert/strict'
import { start, finish, loadKey } from '../server/oauth.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

// Shape from https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key (read 2026-12-19).
const keyInfo = {
  label: 'sk-or-v1-abc...xyz',
  limit: 10,
  limit_remaining: 7.5,
  limit_reset: null,
  usage: 2.5,
  usage_daily: 0.5,
  is_free_tier: false,
  is_management_key: false,
  creator_user_id: 'user_123',
  expires_at: '2027-12-31T23:59:59Z',
  budgets: [],
  rate_limit: { interval: '10s', requests: 10 },
}

// `reply(options)` answers the mocked GET /api/v1/key; every call is recorded.
async function setup(t, reply) {
  const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')
  const db = await memoryDatabase()
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/auth/keys')) return Response.json({ key: 'key-' + JSON.parse(options.body).code })
    calls.push({ url, options })
    return reply(options)
  })
  for (const id of ['work', 'home']) {
    const state = new URL(await start(db, 'alice', id, 'https://example.org')).searchParams.get('state')
    await finish(db, 'alice', secret, id, state)
  }
  const get = (id, owner = 'alice') =>
    api.request('/api/accounts/' + id + '/limits', {}, { db, owner, secret, display: owner })
  return { get, calls, db, secret }
}

test('the owner gets the key limit, remaining, usage, expiry and free tier, and nothing else', async (t) => {
  const { get, calls } = await setup(t, () => Response.json({ data: keyInfo }))
  const res = await get('work')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  const text = await res.text()
  assert.deepEqual(JSON.parse(text), {
    limit: 10,
    limitRemaining: 7.5,
    usage: 2.5,
    expiresAt: '2027-12-31T23:59:59Z',
    isFreeTier: false,
  })
  assert.doesNotMatch(text, /key-work|sk-or|user_123/)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/key')
  assert.equal(calls[0].options.headers.Authorization, 'Bearer key-work')
  assert.equal(calls[0].options.redirect, 'error')
})

test('no limit and no expiry come back as null, including when OpenRouter omits expires_at', async (t) => {
  const { expires_at, ...rest } = keyInfo
  for (const data of [
    { ...keyInfo, limit: null, limit_remaining: null, expires_at: null },
    { ...rest, limit: null, limit_remaining: null },
  ]) {
    t.mock.restoreAll()
    const { get } = await setup(t, () => Response.json({ data }))
    const res = await get('home')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), {
      limit: null,
      limitRemaining: null,
      usage: 2.5,
      expiresAt: null,
      isFreeTier: false,
    })
  }
})

test('another user or an unknown id gets 404 and OpenRouter is not called', async (t) => {
  const { get, calls } = await setup(t, () => Response.json({ data: keyInfo }))
  for (const [id, owner] of [
    ['work', 'bob'],
    ['missing', 'alice'],
    ['bad%20id', 'alice'],
  ]) {
    const res = await get(id, owner)
    assert.equal(res.status, 404)
    assert.doesNotMatch(await res.text(), /key-work/)
  }
  assert.equal(calls.length, 0)
})

test('OpenRouter 401 returns 401 and leaves the stored key in place', async (t) => {
  const { get, db, secret } = await setup(t, () => new Response('', { status: 401 }))
  const res = await get('work')
  assert.equal(res.status, 401)
  assert.doesNotMatch(await res.text(), /key-work/)
  assert.equal((await loadKey(db, 'alice', 'work', secret))?.value, 'key-work')
  assert.ok(await loadKey(db, 'alice', 'home', secret))
})

test('a 10 second timeout, network failure, OpenRouter error or bad body gives 502 and keeps the key', async (t) => {
  const timeouts = []
  const timeout = AbortSignal.timeout
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    timeouts.push(ms)
    return ms === 10000 ? AbortSignal.abort(new DOMException('timed out', 'TimeoutError')) : timeout(ms)
  })
  const replies = [
    // Rejects the way fetch does once its signal aborts.
    (options) => Promise.reject(options.signal.reason),
    () => Promise.reject(new TypeError('fetch failed')),
    () => new Response('', { status: 500 }),
    () => new Response('<html>', { status: 200 }),
    () => Response.json({ data: { limit: 'ten' } }),
  ]
  const { get, db, secret } = await setup(t, (options) => replies.shift()(options))
  for (let i = 0; i < 5; i++) {
    const res = await get('work')
    assert.equal(res.status, 502)
    assert.match((await res.json()).error, /OpenRouter/)
  }
  assert.ok(timeouts.includes(10000))
  assert.ok(await loadKey(db, 'alice', 'work', secret))
})
