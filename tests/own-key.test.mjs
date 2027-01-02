import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { accountHistory } from '../server/account-usage.ts'
import { loadKey } from '../server/oauth.ts'
import { memoryDatabase } from '../server/memory.ts'
import { liveModels } from '../src/models.ts'
import { readStream } from '../src/openrouter.ts'

const secret = Buffer.alloc(32, 1).toString('base64')
const key = 'test-key-that-is-long-enough'
// The fields each company documents for its list of models (read 2027-01-02).
const lists = {
  openai: {
    data: ['gpt-5.2', 'gpt-5.2-2026-01-01', 'gpt-4o-audio', 'gpt-image-2', 'text-embedding-3', 'o3-mini'].map(
      (id) => ({ id }),
    ),
  },
  anthropic: {
    data: [
      {
        id: 'claude-opus-5-6',
        display_name: 'Claude Opus 5.6',
        max_input_tokens: 200000,
        max_tokens: 64000,
        capabilities: { image_input: { supported: true } },
      },
    ],
  },
  google: {
    models: [
      {
        name: 'models/gemini-pro',
        displayName: 'Gemini Pro',
        inputTokenLimit: 1000000,
        outputTokenLimit: 65536,
        supportedGenerationMethods: ['generateContent'],
      },
      { name: 'models/gemini-embedding', supportedGenerationMethods: ['embedContent'] },
    ],
  },
  xai: { models: [{ id: 'grok-5', input_modalities: ['text', 'image'], output_modalities: ['text'] }] },
}
const hosts = {
  openai: 'api.openai.com',
  anthropic: 'api.anthropic.com',
  google: 'generativelanguage.googleapis.com',
  xai: 'api.grok.com',
}
async function setup(t, answer) {
  const db = await memoryDatabase()
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url: new URL(url), ...options })
    // As Google answers: its list refuses a bearer, even beside a good key, and its chat needs one.
    const { pathname, hostname } = new URL(url)
    if (hostname === hosts.google && !!options.headers.Authorization !== pathname.includes('/openai/'))
      return Response.json({ error: { code: 401 } }, { status: 401 })
    return answer(new URL(url), options)
  })
  const call = (method, path, body, owner = 'ada') =>
    api.request(
      '/api/' + path,
      {
        method,
        headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      },
      { db, owner, display: owner, secret },
    )
  return { db, calls, call }
}
const streamed = () =>
  new Response(
    'data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n' +
      'data: {"choices":[],"usage":{"total_tokens":12}}\n\ndata: [DONE]\n\n',
  )

for (const [provider, family, model] of [
  ['openai', 'GPT', 'gpt-5.2'],
  ['anthropic', 'Claude', 'claude-opus-5-6'],
  ['google', 'Gemini', 'gemini-pro'],
  ['xai', 'Grok', 'grok-5'],
])
  test('a person connects ' + family + ' with an API key, and only that company gets the key', async (t) => {
    const { calls, call, db } = await setup(t, (_, { method }) =>
      method === 'POST' ? streamed() : Response.json(lists[provider]),
    )
    const accountId = provider + '-1'
    const connected = await call('PUT', 'accounts/' + accountId + '/key', { key: ' ' + key + '\n' })
    assert.equal(connected.status, 200)
    assert.ok(!(await connected.text()).includes(key))
    const models = liveModels((await (await call('POST', 'models', { accountId })).json()).data)
    assert.equal(models[0].family, family)
    assert.ok(models[0].modelId.endsWith('/' + model))
    const reply = await call('POST', 'reply', {
      accountId,
      model: models[0].modelId,
      prompt: 'Hello',
      search: true,
    })
    assert.equal(reply.status, 200)
    let text = ''
    for await (const piece of readStream(reply.body)) text += piece
    assert.equal(text, 'Hi')
    const sent = JSON.parse(calls.at(-1).body)
    assert.equal(sent.model, model)
    assert.equal(sent.tools, undefined)
    assert.equal((await accountHistory(db, 'ada'))[0].tokens, 12)
    // Neither of these may take the key to OpenRouter.
    assert.equal((await call('GET', 'accounts/' + accountId + '/limits')).status, 404)
    assert.equal((await call('POST', 'pictures', { accountId, model: 'x/y', prompt: 'A cat' })).status, 400)
    assert.equal((await call('POST', 'oauth/start', { id: accountId })).status, 503)
    assert.deepEqual([...new Set(calls.map((c) => c.url.host))], [hosts[provider]])
    // Nobody else can use it.
    assert.equal((await call('POST', 'models', { accountId }, 'bob')).status, 401)
    await call('DELETE', 'accounts/' + accountId)
    assert.equal(await loadKey(db, 'ada', accountId, secret), undefined)
  })

test('the list leaves out models that cannot chat', async (t) => {
  const { call } = await setup(t, () => Response.json(lists.openai))
  await call('PUT', 'accounts/openai-1/key', { key })
  const { data } = await (await call('POST', 'models', { accountId: 'openai-1' })).json()
  assert.deepEqual(
    data.map((m) => m.id),
    ['openai/gpt-5.2', 'openai/o3-mini'],
  )
})

test('a key the company refuses is not stored, and its answer is not repeated', async (t) => {
  // What each company really answers to a wrong key (tried 2027-01-02).
  const refusals = {
    openai: [401, '{"error":{"message":"Incorrect API key provided: ' + key + '"}}'],
    anthropic: [401, '{"error":{"message":"Invalid bearer token"}}'],
    google: [400, '{"error":{"message":"API key not valid. Please pass a valid API key."}}'],
    xai: [400, '{"error":"Incorrect API key provided."}'],
  }
  for (const [provider, [status, body]] of Object.entries(refusals)) {
    const { call, db } = await setup(t, () => new Response(body, { status }))
    const response = await call('PUT', 'accounts/' + provider + '-1/key', { key })
    assert.equal(response.status, 400)
    const { error } = await response.json()
    assert.match(error, /didn’t accept this key/)
    assert.ok(!error.includes(key))
    assert.equal(await loadKey(db, 'ada', provider + '-1', secret), undefined)
    t.mock.restoreAll()
  }
})

test('keys go only to companies Tandem knows, and only when they look like keys', async (t) => {
  const { call, calls } = await setup(t, () => Response.json(lists.openai))
  assert.equal((await call('PUT', 'accounts/work/key', { key })).status, 404)
  assert.equal((await call('PUT', 'accounts/tandem/key', { key })).status, 404)
  for (const bad of ['', 'short', 'two words that are long enough', key + '\r\nX-Other: 1'])
    assert.equal((await call('PUT', 'accounts/openai-1/key', { key: bad })).status, 400)
  assert.equal(calls.length, 0)
})

test('a key that stops working is removed, and a limit is not mistaken for that', async (t) => {
  let status = 200
  const { call, db } = await setup(t, () =>
    status === 200 ? Response.json(lists.anthropic) : new Response('{}', { status }),
  )
  await call('PUT', 'accounts/anthropic-1/key', { key })
  const ask = () =>
    call('POST', 'reply', { accountId: 'anthropic-1', model: 'anthropic/claude-opus-5-6', prompt: 'Hello' })
  status = 429
  assert.equal((await ask()).status, 502)
  assert.ok(await loadKey(db, 'ada', 'anthropic-1', secret))
  status = 401
  assert.equal((await ask()).status, 401)
  assert.equal(await loadKey(db, 'ada', 'anthropic-1', secret), undefined)
})
