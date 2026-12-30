import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { readWorkspace, writeRecord } from '../server/database.ts'
import { invite, join } from '../server/sharing.ts'
import { createWriter } from '../src/storage.ts'

test('a guest’s long import is saved in parts, and a retry sends only what is missing', async (t) => {
  const db = await memoryDatabase()
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Trip', shared: true, team: [], context: {} },
    messages: [],
    versions: [],
  })
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  const sent = []
  let fail = 0
  t.mock.method(globalThis, 'fetch', (path, init) => {
    if (path.endsWith('/turns')) {
      const { messages } = sentBody(init)
      if (sent.push(messages.length) === fail) return Response.json({ error: 'down' }, { status: 503 })
    }
    return api.request(path, init, { db, owner: 'bea', display: 'Bea', secret: '' })
  })
  const messages = Array.from({ length: 250 }, (_, i) => ({
    id: 'm' + i,
    author: 'You',
    text: 'Message ' + i,
    time: i,
    manual: true,
  }))
  const metadata = { title: 'Trip', guest: { owner: 'ada', name: 'Ada', role: 'edit' } }
  let error
  const writer = createWriter([{ id: 's1', revision: '', metadata, messages: [], versions: [] }], (e) => (error = e))
  writer.name('Bea')
  const s = { id: 's1', ...metadata, messages, versions: [] }
  const saved = async () => (await readWorkspace(db, 'ada'))[0].messages.map((m) => m.id)
  // The second part fails.
  fail = 2
  writer.session(s)
  await writer.flush()
  assert.equal(error, 'down')
  assert.equal((await saved()).length, 100)
  // A message sent after the import goes out too.
  messages.push({ id: 'later', author: 'You', text: 'Later', time: 251 })
  writer.session(s)
  await writer.flush()
  assert.equal(error, '')
  assert.deepEqual(sent, [100, 100, 100, 51])
  assert.deepEqual(
    await saved(),
    messages.map((m) => m.id),
  )
})
