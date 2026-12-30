import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { readWorkspace } from '../server/database.ts'
import { createWriter } from '../src/storage.ts'

test('every method that can carry a body stops at the size limit', async () => {
  const env = { db: await memoryDatabase(), owner: 'ada', display: 'Ada', secret: '' }
  const part = new Uint8Array(1024 * 1024)
  for (const [method, path] of [
    ['DELETE', '/api/account'],
    ['POST', '/api/join'],
    ['PUT', '/api/records/s1'],
  ]) {
    let read = 0
    // No length is given, as in a chunked request.
    const body = new ReadableStream({
      pull(controller) {
        if (read === 24) return controller.close()
        read++
        controller.enqueue(part)
      },
    })
    const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }
    const response = await api.request(path, { method, headers, body, duplex: 'half' }, env)
    assert.equal(response.status, 413, method)
    assert.match((await response.json()).error, /more than 8 MB/)
    assert.ok(read < 12, method + ' read ' + read + ' MB')
  }
})

test('a save that is too large says so, and goes through once the file is removed', async (t) => {
  const db = await memoryDatabase()
  const env = { db, owner: 'ada', display: 'Ada', secret: '' }
  t.mock.method(globalThis, 'fetch', (path, init) => {
    // Browsers send the length.
    const headers = { ...init.headers, 'Content-Length': String(Buffer.byteLength(init.body)) }
    return api.request(path, { ...init, headers }, env)
  })
  let error
  const writer = createWriter([], (e) => (error = e))
  const file = { kind: 'file', id: 'f1', name: 'big.txt', text: 'x'.repeat(9 * 1024 * 1024) }
  const messages = [
    { id: 't1', author: 'You', text: 'See this', time: 1, attachments: [file] },
    { id: 't2', author: 'You', text: 'And this', time: 2 },
  ]
  const s = { id: 's1', title: 'Trip', team: [], context: {}, messages, versions: [] }
  writer.session(s)
  await writer.flush()
  assert.match(error, /more than 8 MB.*Remove a large file/)
  messages[0].attachments = []
  await writer.flush()
  assert.equal(error, '')
  assert.deepEqual(
    (await readWorkspace(db, 'ada'))[0].messages.map((m) => m.id),
    ['t1', 't2'],
  )
})
