import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { start, finish } from '../server/oauth.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

async function setup(t, answer) {
  const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')
  const db = await memoryDatabase()
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/auth/keys')) return Response.json({ key: 'key' })
    sent.push(sentBody(options))
    return answer(sent.at(-1))
  })
  const state = new URL(await start(db, 'alice', 'work', 'https://example.org')).searchParams.get(
    'state',
  )
  await finish(db, 'alice', secret, 'work', state)
  const post = (kind, body) =>
    api.request(
      '/api/' + kind,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tandem': '1' },
        body: JSON.stringify({ accountId: 'work', model: 'a/model', prompt: 'Hi', ...body }),
      },
      { db, owner: 'alice', secret, display: 'alice' },
    )
  return { post, sent }
}
const done = () => new Response('data: [DONE]\n\n')

test('only a chat reply may search, at most twice', async (t) => {
  const { post, sent } = await setup(t, done)
  assert.equal((await post('reply', { search: true })).status, 200)
  await post('reply', {})
  await post('synthesis', { search: true })
  assert.deepEqual(
    sent.map((body) => body.tools?.[0].type),
    ['openrouter:web_search', undefined, undefined],
  )
  assert.equal(sent[0].tools[0].parameters.max_uses, 2)
})

test('a model that takes no tools still answers', async (t) => {
  const { post, sent } = await setup(t, (body) =>
    body.tools ? new Response('', { status: 404 }) : done(),
  )
  assert.equal((await post('reply', { search: true })).status, 200)
  assert.equal(sent.length, 2)
})
