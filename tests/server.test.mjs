import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { readWorkspace, writeRecord } from '../server/database.ts'
import { createWriter } from '../src/storage.ts'
const settings = { owner: 'alice', display: 'Alice', secret: '' }
test('private records reject anonymous and cross-origin requests', async () => {
  const db = await memoryDatabase()
  assert.equal((await api.request('/api/workspace', {}, { ...settings, db, owner: '' })).status, 401)
  const res = await api.request(
    '/api/records/s',
    { method: 'PUT', headers: { origin: 'https://elsewhere.test', 'X-Tandem': '1' } },
    { ...settings, db },
  )
  assert.equal(res.status, 403)
  const proxied = await api.request(
    'http://127.0.0.1:3000/api/records/s',
    {
      method: 'PUT',
      headers: {
        origin: 'https://preview.amplify.app',
        'X-Tandem': '1',
        'Sec-Fetch-Site': 'same-origin',
        'Content-Type': 'application/json',
      },
      body: '{}',
    },
    { ...settings, db },
  )
  assert.notEqual(proxied.status, 403)
  const cross = await api.request(
    '/api/records/s',
    {
      method: 'PUT',
      headers: {
        origin: 'https://elsewhere.test',
        'X-Tandem': '1',
        'Sec-Fetch-Site': 'cross-site',
      },
    },
    { ...settings, db },
  )
  assert.equal(cross.status, 403)
})
test('session and version writes are atomic, owner-scoped, and protected from stale tabs', async () => {
  const db = await memoryDatabase()
  const first = {
    metadata: { title: 'One' },
    messages: [{ id: '1', text: 'Hello', author: 'You' }],
    versions: [],
    revision: '',
  }
  const revision = await writeRecord(db, 'alice', 's', first)
  await writeRecord(db, 'bob', 's', { ...first, metadata: { title: 'Bob' } })
  const append = {
    ...first,
    messages: [{ id: '2', text: 'Hello again', author: 'Gemini' }],
    versions: [{ number: 1, tag: 'Manual', text: '# One', time: 3 }],
    revision,
  }
  const next = await writeRecord(db, 'alice', 's', append)
  assert.equal(
    await writeRecord(db, 'alice', 's', { ...append, messages: [{ id: '3', text: 'Stale' }] }),
    null,
  )
  await assert.rejects(
    writeRecord(db, 'alice', 's', { ...append, revision: next, metadata: { title: 'Must roll back' } }),
  )
  const [s] = await readWorkspace(db, 'alice')
  assert.equal(s.metadata.title, 'One')
  assert.equal(s.messages.length, 2)
  assert.equal(s.versions.length, 1)
  assert.equal(s.revision, next)
  await writeRecord(db, 'alice', 's', { metadata: null, revision: next, messages: [], versions: [] })
  assert.deepEqual(await readWorkspace(db, 'alice'), [])
  assert.equal((await readWorkspace(db, 'bob'))[0].metadata.title, 'Bob')
  assert.equal(await writeRecord(db, 'alice', 's', append), null)
})
test('typing coalesces into a single write and later saves send only new rows', async (t) => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(JSON.parse(options.body))
    return Response.json({ revision: 'saved' })
  })
  const writer = createWriter([], (message) => assert.equal(message, ''))
  const s = { id: 'one', input: '', messages: [{ id: '1' }], versions: [] }
  for (let i = 0; i < 100; i++) {
    s.input += 'a'
    writer.session(s)
  }
  assert.equal(requests.length, 0)
  await writer.flush()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].metadata.input.length, 100)
  s.messages.push({ id: '2' })
  writer.session(s)
  await writer.flush()
  assert.deepEqual(requests[1].messages, [{ id: '2' }])
  assert.equal(requests[1].revision, 'saved')
})
test('two large imports round-trip outside localStorage', async () => {
  const db = await memoryDatabase()
  for (const id of ['a', 'b'])
    await writeRecord(db, 'alice', id, {
      revision: '',
      metadata: { title: id },
      versions: [],
      messages: Array.from({ length: 800 }, (_, i) => ({
        id: String(i),
        text: 'é'.repeat(980),
        author: 'You',
      })),
    })
  const records = await readWorkspace(db, 'alice')
  assert.equal(records.length, 2)
  for (const record of records) assert.equal(record.messages.length, 800)
})
