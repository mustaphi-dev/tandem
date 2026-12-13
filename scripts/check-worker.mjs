import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import worker from '../dist/server/index.js'

test('production assets, private identity and D1 session writes work together', async () => {
  const sqlite = new DatabaseSync(':memory:')
  for (const name of readdirSync('drizzle')
    .filter((f) => f.endsWith('.sql'))
    .sort())
    sqlite.exec(readFileSync('drizzle/' + name, 'utf8'))
  const DB = {
    prepare(sql) {
      return { bind: (...args) => ({ sql, args }) }
    },
    async batch(queries) {
      return queries.map((q) => ({ results: sqlite.prepare(q.sql).all(...q.args) }))
    },
  }
  const origin = 'https://tandem.test'
  const call = (path, opts = {}) => worker.fetch(new Request(origin + path, opts), { DB })
  const headers = { 'X-Tandem': '1', 'oai-authenticated-user-id': 'demo', origin }
  const index = await call('/')
  const js = (await index.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  assert.ok(js)
  assert.match((await call(js)).headers.get('content-type'), /javascript/)
  const bundle = await (await call(js)).text()
  assert.ok(!/Send with Enter|Test with simulated replies|I’d start here\.|simulatedDraft/.test(bundle))
  assert.equal((await call('/api/workspace')).status, 401)
  const path = '/api/records/one'
  const imageId = '7ace16631afc1234'
  const cover = readFileSync('public/assets/roam.webp')
  const body = JSON.stringify({
    revision: '',
    metadata: { title: 'First session', images: { [imageId]: '' } },
    uploads: { [imageId]: 'data:image/webp;base64,' + cover.toString('base64') },
    messages: [{ id: 'a', author: 'You', text: 'Hello' }],
    versions: [{ number: 1, text: '# Draft', time: 42, tag: 'Manual' }],
  })
  const put = () => call(path, { method: 'PUT', headers, body })
  assert.equal((await put()).status, 200)
  assert.equal((await put()).status, 409)
  const { records, hosted } = await (await call('/api/workspace', { headers })).json()
  assert.equal(hosted, true)
  assert.equal(records[0].messages[0].text, 'Hello')
  assert.equal(records[0].versions[0].text, '# Draft')
  const imageUrl = '/api/images/one/' + imageId
  const stored = await call(imageUrl, { headers })
  assert.equal(stored.headers.get('Content-Type'), 'image/webp')
  assert.equal(stored.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(Buffer.from(await stored.arrayBuffer()), cover)
  assert.equal((await call(imageUrl)).status, 401)
  assert.equal(
    (await call(imageUrl, { headers: { ...headers, 'oai-authenticated-user-id': 'other' } })).status,
    404,
  )
  sqlite.close()
})
