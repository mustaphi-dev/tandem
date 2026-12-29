import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { savedFiles } from '../core/files.ts'

const call = (env, method, path, body) =>
  api.request(
    '/api/' + path,
    {
      method,
      headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    },
    env,
  )
async function setup() {
  const db = await memoryDatabase()
  const as = (owner) => ({ db, owner, display: owner, secret: '' })
  const [ada, bea] = [as('ada'), as('bea')]
  await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Trip', context: {} },
    messages: [],
    versions: [],
  })
  const { token } = await (
    await call(ada, 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
  ).json()
  await call(bea, 'POST', 'join', { token, name: 'Bea' })
  return { ada, bea, read: async () => (await call(ada, 'GET', 'shared/ada/s1')).json() }
}
const turn = (id, extra) => ({ id, author: 'You', text: id, time: 1, ...extra })

test('a field of the wrong kind is dropped from a guest’s message, and the rest is kept', async () => {
  const { bea, read } = await setup()
  const file = { kind: 'file', id: 'f1', name: 'a.txt', text: 'Hello' }
  const link = { kind: 'link', id: 'l1', name: 'example.com', url: 'https://example.com/' }
  const image = { kind: 'image', id: 'i1', name: 'Photo', from: 'i0' }
  const good = {
    attachments: [file, link, image],
    recipients: ['GPT'],
    mentioned: ['Kimi'],
    note: 'Note',
    section: 2,
    parallel: true,
    filing: { kind: 'add', title: 'Trip' },
  }
  const messages = [
    turn('good', good),
    turn('object', { attachments: {}, recipients: 'GPT', mentioned: 5, note: {}, error: {}, filing: 'x' }),
    turn('items', {
      attachments: [
        null,
        { kind: 'file', id: 'x' },
        { kind: 'other', id: 'y', name: 'z' },
        { ...link, url: 'javascript:alert(1)' },
        file,
      ],
      recipients: [{}],
      section: 'one',
    }),
  ]
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', { name: 'Bea', messages })
  assert.equal(sent.status, 200)
  const saved = (await read()).messages
  const bare = { author: 'You', time: 1, by: 'Bea', byId: 'bea' }
  assert.deepEqual(saved, [
    { id: 'good', text: 'good', ...bare, ...good },
    { id: 'object', text: 'object', ...bare },
    { id: 'items', text: 'items', ...bare, attachments: [file] },
  ])
  const session = { id: 's1', title: 'Trip', context: {}, updated: 1, messages: saved, versions: [] }
  assert.equal(savedFiles([session]).length, 3)
})

test('versions and drafts from a guest keep only fields of the right kind', async () => {
  const { bea, read } = await setup()
  const base = { number: 1, tag: 'Manual edit', time: 1, text: 'Plan' }
  const good = { at: 1, context: '{}', cover: true, disagreements: ['Price'] }
  const bad = { at: 'x', context: {}, cover: {}, disagreements: 'Price' }
  const response = await call(bea, 'POST', 'shared/ada/s1/draft', {
    versions: [
      { ...base, ...good },
      { ...base, number: 2, time: 2, ...bad },
    ],
    proposal: { ...base, number: 3, ...bad },
    decisions: [],
  })
  assert.equal(response.status, 200)
  const { versions, metadata } = await read()
  assert.deepEqual(versions, [
    { ...base, ...good },
    { ...base, number: 2, time: 2 },
  ])
  assert.deepEqual(metadata.proposal, { ...base, number: 3 })
})
