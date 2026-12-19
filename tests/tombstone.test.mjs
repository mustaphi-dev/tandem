import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { markDeleted, isDeleted } from '../server/tombstone.ts'

const day = 24 * 60 * 60 * 1000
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
const record = { revision: '', metadata: { title: 'Plan', team: [] }, messages: [], versions: [] }
async function setup() {
  const db = await memoryDatabase()
  const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
  const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
  const rows = async (table, owner) =>
    (await db.atomic([sql`select * from ${sql.raw('tandem.' + table)} where owner = ${owner}`]))[0]
  return { db, ada, bea, rows }
}
function assertEnded(response) {
  assert.equal(response.status, 401)
  assert.equal(response.headers.get('X-Tandem-Session'), 'ended')
}

test('a deleted account’s token is refused on reads and writes, and nothing is written', async () => {
  const { db, ada, rows } = await setup()
  assert.equal((await call(ada, 'GET', 'workspace')).status, 200)
  await markDeleted(db, 'ada', Date.now())
  assertEnded(await call(ada, 'GET', 'workspace'))
  assertEnded(await call(ada, 'GET', 'usage'))
  assertEnded(await call(ada, 'PUT', 'records/s1', record))
  assertEnded(await call(ada, 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' }))
  assert.deepEqual(await rows('sessions', 'ada'), [])
})

test('other users are unaffected by someone else’s tombstone', async () => {
  const { db, bea, rows } = await setup()
  await markDeleted(db, 'ada', Date.now())
  assert.equal((await call(bea, 'GET', 'workspace')).status, 200)
  assert.equal((await call(bea, 'PUT', 'records/s1', record)).status, 200)
  assert.equal((await rows('sessions', 'bea')).length, 1)
})

test('a tombstone older than 24 hours no longer blocks', async () => {
  const { db, ada } = await setup()
  const now = Date.now()
  await markDeleted(db, 'ada', now - day + 60_000)
  assert.equal(await isDeleted(db, 'ada', now), true)
  assertEnded(await call(ada, 'GET', 'workspace'))
  await db.atomic([sql`update tandem.deleted_users set deleted = ${now - day - 60_000}`])
  assert.equal(await isDeleted(db, 'ada', now), false)
  assert.equal((await call(ada, 'GET', 'workspace')).status, 200)
})

test('markDeleted twice is safe and never shortens the window', async () => {
  const { db, ada, rows } = await setup()
  const now = Date.now()
  await markDeleted(db, 'ada', now)
  await markDeleted(db, 'ada', now)
  await markDeleted(db, 'ada', now - 2 * day)
  const tombstones = await rows('deleted_users', 'ada')
  assert.equal(tombstones.length, 1)
  assert.equal(Number(tombstones[0].deleted), now)
  assertEnded(await call(ada, 'GET', 'workspace'))
  await assert.rejects(markDeleted(db, '', now), /owner required/)
})

test('a failed tombstone lookup fails the request instead of letting it through', async (t) => {
  const { ada } = await setup()
  t.mock.method(console, 'error', () => {})
  // Only the tombstone query fails, so a swallowed error would let the read return 200.
  const broken = {
    ...ada.db,
    atomic: (queries) =>
      queries.some((q) => JSON.stringify(q).includes('deleted_users'))
        ? Promise.reject(new Error('database down'))
        : ada.db.atomic(queries),
  }
  assert.equal((await call({ ...ada, db: broken }, 'GET', 'workspace')).status, 500)
  assert.equal((await call({ ...ada, db: broken }, 'PUT', 'records/s1', record)).status, 500)
})

test('signed-out requests still get the session-ended 401 without a lookup', async () => {
  const { ada } = await setup()
  const broken = { ...ada.db, atomic: async () => Promise.reject(new Error('should not be called')) }
  assertEnded(await call({ ...ada, owner: '', db: broken }, 'GET', 'workspace'))
})
