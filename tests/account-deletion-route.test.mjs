import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import { markDeleted } from '../server/tombstone.ts'
import { api } from '../server/api.ts'

const right = { confirm: 'delete my account' }
async function setup() {
  const db = await memoryDatabase()
  const removed = []
  let fail = false
  const admin = {
    getUser: async () => ({ data: { user: null }, error: null }),
    deleteUser: async ({ userId }) => {
      removed.push(userId)
      return fail ? { error: { status: 500, code: 'X' } } : { error: null }
    },
  }
  for (const owner of ['ada', 'bea'])
    await writeRecord(db, owner, owner + '-s', {
      revision: '',
      metadata: { title: 'Plan', team: [] },
      messages: [{ id: owner + '-t', author: 'You', text: 'Hi', time: 1 }],
      versions: [],
    })
  const call = (body, { owner = 'ada', method = 'DELETE', path = 'account', headers } = {}) =>
    api.request(
      '/api/' + path,
      {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Tandem': '1', ...headers },
        body: body && JSON.stringify(body),
      },
      { db, owner, secret: '', display: owner, admin },
    )
  const rows = async (owner) =>
    (await db.atomic([sql`select 1 from tandem.sessions where owner=${owner}`]))[0].length
  return { db, call, rows, removed, failing: (value) => (fail = value) }
}

test('a wrong confirmation, another site or no sign-in deletes nothing', async () => {
  const { call, rows, removed } = await setup()
  assert.equal((await call({ confirm: 'yes' })).status, 400)
  assert.equal((await call(right, { owner: '' })).status, 401)
  assert.equal((await call(right, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403)
  assert.equal(await rows('ada'), 1)
  assert.deepEqual(removed, [])
})

test('deleting removes only that person, and their open sign-in is refused afterwards', async () => {
  const { call, rows, removed } = await setup()
  assert.equal((await call(right)).status, 200)
  assert.deepEqual([await rows('ada'), await rows('bea'), removed], [0, 1, ['ada']])
  assert.equal((await call(undefined, { method: 'GET', path: 'workspace' })).status, 401)
  // Again with the same token: still allowed, and it brings nothing back.
  assert.equal((await call(right)).status, 200)
  assert.equal(await rows('ada'), 0)
})

test('when the sign-in service fails, the person can try again', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { call, failing } = await setup()
  failing(true)
  assert.equal((await call(right)).status, 502)
  failing(false)
  assert.equal((await call(right)).status, 200)
})

test('a day-old deletion mark is erased by the next deletion', async () => {
  const { db } = await setup()
  await markDeleted(db, 'old', 1)
  await markDeleted(db, 'new', Date.now())
  const [marks] = await db.atomic([sql`select owner from tandem.deleted_users`])
  assert.deepEqual(
    marks.map((m) => m.owner),
    ['new'],
  )
})

test('the window says what is kept, and its button waits for the typed words', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { DeleteForm } = await vite.ssrLoadModule('/src/components/DeleteAccount.tsx')
  const html = renderToStaticMarkup(createElement(DeleteForm, { store: {}, close() {} }))
  for (const text of ['Former member', 'backups', 'openrouter.ai/keys', 'small record for 12 months'])
    assert.ok(html.includes(text), text)
  assert.match(html, /<button[^>]*disabled=""[^>]*>Delete account</)
})
