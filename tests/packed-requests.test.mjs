// The firewall in front of the app refuses text that holds code, so the browser packs it (ADR-0057).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { getRequestListener } from '@hono/node-server'
import { api } from '../server/api.ts'
import { readWorkspace } from '../server/database.ts'
import { memoryDatabase } from '../server/memory.ts'
import { servePublic } from '../server/public.ts'
import { request } from '../src/openrouter.ts'
import { createWriter } from '../src/storage.ts'
import { sentText } from './sent-body.mjs'

const svg = '```html\n<svg onload="go()"><script>alert(1)</script></svg>\n```\ncat ../../etc/passwd · ünïcode 🦄'
const session = (id, text) => ({
  id, title: id, team: [], context: {}, versions: [],
  messages: [{ id: id + '-1', author: 'You', text, time: 1 }],
})
const place = async () => ({ db: await memoryDatabase(), owner: 'ada', display: 'Ada', secret: '' })

test('code in a message leaves the browser packed and arrives whole', async (t) => {
  const env = await place()
  const sent = []
  t.mock.method(globalThis, 'fetch', (path, init) => {
    sent.push(init)
    return api.request(path, init, env)
  })
  const writer = createWriter([], () => {})
  writer.session(session('s1', svg))
  await writer.flush()
  assert.equal(sent[0].headers['Content-Type'], 'application/gzip')
  assert.doesNotMatch(Buffer.from(sent[0].body).toString('latin1'), /svg|script|passwd/)
  assert.match(sentText(sent[0]), /passwd/)
  assert.equal((await readWorkspace(env.db, 'ada'))[0].messages[0].text, svg)
})
for (const overrideGlobalObjects of [true, false])
  test('over a real connection, with the server’s own request object ' + overrideGlobalObjects, async (t) => {
    const env = await place()
    const { Request, Response } = globalThis
    const listener = getRequestListener((r) => api.fetch(r, env), { overrideGlobalObjects })
    const server = createServer(listener).listen(0, '127.0.0.1')
    await new Promise((done) => server.once('listening', done))
    t.after(() => {
      server.close()
      Object.assign(globalThis, { Request, Response })
    })
    const url = 'http://127.0.0.1:' + server.address().port + '/api/records/s1'
    const { messages, ...metadata } = session('s1', svg)
    const put = (body) =>
      fetch(url, { method: 'PUT', body, headers: { 'X-Tandem': '1', 'Content-Type': 'application/gzip' } })
    const pack = (text) => gzipSync(JSON.stringify({ revision: '', metadata, messages: [{ ...messages[0], text }], versions: [] }))
    assert.equal((await put(pack('x'.repeat(9 * 1024 * 1024)))).status, 413)
    assert.equal((await put(Buffer.from('not gzip'))).status, 500)
    assert.equal((await put(pack(svg))).status, 200)
    assert.equal((await readWorkspace(env.db, 'ada'))[0].messages[0].text, svg)
  })
test('plain JSON from an older tab still works', async () => {
  const env = await place()
  const body = JSON.stringify({ revision: '', metadata: { title: 'Old' }, messages: [], versions: [] })
  const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }
  assert.equal((await api.request('/api/records/s1', { method: 'PUT', headers, body }, env)).status, 200)
})
test('a small body that unpacks to a huge one stops at the limit, and a broken one is refused', async () => {
  const env = await place()
  const send = (body) =>
    api.request('/api/records/s1', {
      method: 'PUT', body,
      headers: { 'X-Tandem': '1', 'Content-Type': 'application/gzip', 'Content-Length': String(body.length) },
    }, env)
  const bomb = gzipSync(Buffer.alloc(200 * 1024 * 1024))
  assert.ok(bomb.length < 300 * 1024)
  const before = process.memoryUsage().rss
  assert.equal((await send(bomb)).status, 413)
  assert.ok(process.memoryUsage().rss - before < 100 * 1024 * 1024, 'it was not unpacked whole')
  assert.ok((await send(Buffer.from('not gzip'))).status >= 400)
  assert.ok((await send(gzipSync('{"revision":""}').subarray(0, 15))).status >= 400)
  assert.deepEqual(await readWorkspace(env.db, 'ada'), [])
})
test('a report about a public page is unpacked too, and keeps its own limit', async () => {
  const db = await memoryDatabase()
  const report = (detail) =>
    servePublic(db, new Request('http://x/api/public/t/report', {
      method: 'POST', body: gzipSync(JSON.stringify({ reason: 'other', detail })),
      headers: { 'X-Tandem': '1', 'Content-Type': 'application/gzip' },
    }), 'x'.repeat(24), 'report')
  assert.equal((await report('<script>')).status, 404, 'read, and the page does not exist')
  assert.equal((await report('a'.repeat(9000))).status, 400)
})
test('a refusal by the firewall says so', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>Request blocked', { status: 403 }))
  await assert.rejects(request('records/s1', {}), /A firewall blocked this before it reached Tandem/)
})
test('one refused session does not hold back the others, and is tried again', async (t) => {
  const env = await place()
  let refuse = true
  t.mock.method(globalThis, 'fetch', async (path, init) =>
    refuse && path.endsWith('/bad') ? new Response('', { status: 403 }) : api.request(path, init, env))
  let error
  const writer = createWriter([], (e) => (error = e))
  writer.session(session('bad', 'One'))
  writer.session(session('good', 'Two'))
  await writer.flush()
  assert.match(error, /firewall/)
  assert.deepEqual((await readWorkspace(env.db, 'ada')).map((r) => r.id), ['good'])
  refuse = false
  await writer.flush()
  assert.equal(error, '')
  assert.equal((await readWorkspace(env.db, 'ada')).length, 2)
})
test('without a connection nothing else is tried, and nothing is lost', async (t) => {
  const env = await place()
  let calls = 0
  let offline = true
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    calls++
    if (offline) throw new TypeError('Failed to fetch')
    return api.request(path, init, env)
  })
  const writer = createWriter([], () => {})
  for (const id of ['a', 'b', 'c']) writer.session(session(id, id))
  await writer.flush()
  assert.equal(calls, 1)
  offline = false
  await writer.flush()
  assert.equal((await readWorkspace(env.db, 'ada')).length, 3)
})
