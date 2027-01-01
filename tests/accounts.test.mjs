import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { BUDGET, mostRead } from '../core/prompt.ts'
import { createHash } from 'node:crypto'
import { authorization, start, finish, loadKey } from '../server/oauth.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { accounts } from '../server/database.ts'
import { liveModels } from '../src/models.ts'
import { markDeleted } from '../server/tombstone.ts'

test('sign-in carries a unique state and SHA-256 challenge, keeping the verifier local', async () => {
  const callback = 'https://example.com/connect.html'
  const verifier = 'sufficiently-long-test-string-for-the-proof-key-exchange'
  const { origin, searchParams } = new URL(await authorization(callback, verifier, 'test-state'))
  assert.equal(origin, 'https://openrouter.ai')
  assert.equal(searchParams.get('code_challenge_method'), 'S256')
  assert.equal(
    searchParams.get('code_challenge'),
    createHash('sha256').update(verifier).digest('base64url'),
  )
  assert.equal(searchParams.get('state'), 'test-state')
  assert.equal(searchParams.get('callback_url'), callback)
  assert.ok(!searchParams.toString().includes(verifier))
})

const catalogue = [
  { id: 'google/gemini-test', name: 'Google: Gemini Test', pricing: { prompt: 0, completion: 0 } },
  { id: 'google/gemma-test', name: 'Google: Gemma Test' },
  { id: 'other/chat', name: 'Other: Chat' },
  { id: 'other/image-only', architecture: { output_modalities: ['image'] } },
  { id: 'other/speech', architecture: { input_modalities: ['audio'] } },
  { id: 'openrouter/auto' },
]
test('live catalog keeps text variants and separates families from the same provider', () => {
  const models = liveModels(catalogue)
  assert.deepEqual(
    models.map((x) => x.family),
    ['Gemini', 'Gemma', 'AI-other'],
  )
  assert.equal(models[0].name, 'Gemini Test')
})

async function setup(t, status = 200) {
  const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')
  const db = await memoryDatabase()
  const env = { db, owner: 'alice', secret, display: 'Alice' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = options.body && sentBody(options)
    if (url.endsWith('/auth/keys')) {
      assert.equal(body.code_challenge_method, 'S256')
      assert.ok(body.code_verifier.length > 43)
      return Response.json({ key: 'key-' + body.code })
    }
    calls.push({ url, body, auth: options.headers.Authorization })
    if (url.endsWith('/models/user')) return Response.json({ data: catalogue })
    return new Response('data: [DONE]\n\n', { status })
  })
  const post = (path, body) =>
    api.request(
      '/api/' + path,
      {
        method: 'POST',
        headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      env,
    )
  async function authorize(id) {
    const res = await post('oauth/start', { id })
    const { searchParams } = new URL((await res.json()).url)
    assert.equal(searchParams.get('limit'), '10')
    assert.equal(searchParams.get('expiration'), 'never')
    const callback = await api.request(
      '/api/oauth/callback?code=' + id + '&state=' + searchParams.get('state'),
      {},
      env,
    )
    assert.equal(callback.status, 303)
    assert.equal(callback.headers.get('location'), '/connected.html#' + id)
  }
  return { env, post, authorize, calls }
}
test('no key is stored for an account deleted during the sign-in', async (t) => {
  const {
    env: { db, owner, secret },
  } = await setup(t)
  const url = new URL(await start(db, owner, 'work', 'https://example.org'))
  const answer = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (...args) => {
    await markDeleted(db, owner, Date.now())
    return answer(...args)
  })
  await assert.rejects(finish(db, owner, secret, 'private', url.searchParams.get('state')), /Account deleted/)
  assert.deepEqual(await db.orm.select().from(accounts), [])
})
test('the account key stays encrypted, OAuth state is single-use, bound to its owner, and never exported', async (t) => {
  const {
    env: { db, owner, secret },
    post,
  } = await setup(t)
  const url = new URL(await start(db, owner, 'work', 'https://example.org'))
  const state = url.searchParams.get('state')
  await assert.rejects(finish(db, 'another', secret, 'private', state))
  assert.equal(await finish(db, owner, secret, 'private', state), 'work')
  await assert.rejects(finish(db, owner, secret, 'private', state))
  const [row] = await db.orm.select().from(accounts)
  assert.doesNotMatch(JSON.stringify(row), /key-private/)
  assert.equal((await loadKey(db, owner, 'work', secret)).value, 'key-private')
  assert.equal(await loadKey(db, 'another', 'work', secret), undefined)
  await assert.rejects(loadKey(db, owner, 'work', Buffer.alloc(32).toString('base64')))
  const r = await post('models', { accountId: 'work' })
  assert.equal(r.status, 200)
  assert.doesNotMatch(await r.text(), /key-private/)
})
test('each model call uses its own account and the server refuses an oversized prompt', async (t) => {
  const { authorize, post, calls } = await setup(t)
  for (const id of ['work', 'home']) await authorize(id)
  for (const kind of ['reply', 'synthesis']) {
    const accountId = kind === 'reply' ? 'home' : 'work'
    const res = await post(kind, { accountId, model: 'google/gemini-test', prompt: 'hello' })
    assert.equal(res.status, 200)
    assert.match(await res.text(), /DONE/)
  }
  assert.deepEqual(
    calls.map((x) => x.auth),
    ['Bearer key-home', 'Bearer key-work'],
  )
  assert.ok(calls.every((x) => x.body.stream && x.body.messages[0].content === 'hello'))
  assert.deepEqual(
    calls.map((x) => x.body.max_tokens),
    [8000, 16000],
  )
  assert.equal(
    (await post('reply', { accountId: 'work', model: 'google/gemini-test', prompt: 'x'.repeat(mostRead + 1) }))
      .status,
    400,
  )
  assert.equal(calls.length, 2)
})
for (const status of [401, 402, 429])
  test('provider ' + status + ' does not cause retries or sign out another account', async (t) => {
    const {
      authorize,
      post,
      calls,
      env: { db, secret, owner },
    } = await setup(t, status)
    for (const id of ['work', 'home']) await authorize(id)
    const res = await post('reply', { accountId: 'work', model: 'google/gemini-test', prompt: 'hello' })
    assert.equal(res.ok, false)
    assert.equal(!!(await loadKey(db, owner, 'work', secret)), status !== 401)
    assert.ok(await loadKey(db, owner, 'home', secret))
    assert.equal(calls.length, 1)
  })

test('the proxy passes validated images with the prompt and rejects remote or excessive inputs', async (t) => {
  const { post, authorize, calls } = await setup(t)
  await authorize('work')
  const body = { accountId: 'work', model: 'google/gemini-test', prompt: 'Describe the image.' }
  const image =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/abYAAAAASUVORK5CYII='
  const result = await post('reply', { ...body, images: [image] })
  assert.equal(result.status, 200)
  assert.deepEqual(calls[0].body.messages[0].content, [
    { type: 'text', text: body.prompt },
    { type: 'image_url', image_url: { url: image } },
  ])
  for (const images of [
    ['data:image/png;base64,YWJj'],
    ['https://example.org/cat.png'],
    Array(21).fill(image),
  ]) {
    assert.equal((await post('reply', { ...body, images })).status, 400)
  }
  assert.equal(calls.length, 1)
})
