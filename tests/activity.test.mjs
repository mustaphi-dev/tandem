import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { recordVisit } from '../server/activity.ts'
import { memoryDatabase } from '../server/memory.ts'
import { markDeleted } from '../server/tombstone.ts'
import { createApiHandler } from '../server/runtime.ts'

// The visit cache lives for the whole process, so each test uses its own owner.
async function lastVisit(db, owner) {
  const [rows] = await db.atomic([
    sql`select to_char(day, 'YYYY-MM-DD') as day from tandem.last_visit where owner = ${owner}`,
  ])
  return rows[0]?.day
}
// Replaces the last_visit write with `outcome()` and leaves every other query alone.
function interceptVisits(db, outcome) {
  const atomic = db.atomic
  const dialect = new PgDialect()
  db.atomic = (queries) =>
    queries.some((q) => dialect.sqlToQuery(q).sql.includes('tandem.last_visit'))
      ? outcome()
      : atomic(queries)
}
const today = () => new Date().toISOString().slice(0, 10)
const options = { hosted: true, secret: () => '' }
const request = () => new Request('https://app.example.test/api/workspace')
// Waits for the handler's fire-and-forget work without a fixed sleep.
async function until(check) {
  for (let i = 0; i < 1000; i++) {
    if (await check()) return
    await new Promise((resolve) => setImmediate(resolve))
  }
  assert.fail('condition not met')
}

test('the first visit inserts a row', async () => {
  const db = await memoryDatabase()
  await recordVisit(db, 'first', '2027-01-05')
  assert.equal(await lastVisit(db, 'first'), '2027-01-05')
})

test('a second visit the same day makes no database call', async (t) => {
  const db = await memoryDatabase()
  await recordVisit(db, 'twice', '2027-01-05')
  const atomic = t.mock.method(db, 'atomic')
  await recordVisit(db, 'twice', '2027-01-05')
  assert.equal(atomic.mock.callCount(), 0)
})

test('parallel first visits the same day make one database call', async (t) => {
  const db = await memoryDatabase()
  const atomic = t.mock.method(db, 'atomic')
  await Promise.all([1, 2, 3].map(() => recordVisit(db, 'parallel', '2027-01-05')))
  assert.equal(atomic.mock.callCount(), 1)
})

test('a visit the next day moves the date forward', async () => {
  const db = await memoryDatabase()
  await recordVisit(db, 'daily', '2027-01-05')
  await recordVisit(db, 'daily', '2027-01-06')
  assert.equal(await lastVisit(db, 'daily'), '2027-01-06')
})

test('an older day never moves the date back', async () => {
  const db = await memoryDatabase()
  await recordVisit(db, 'late', '2027-01-06')
  await recordVisit(db, 'late', '2027-01-05')
  assert.equal(await lastVisit(db, 'late'), '2027-01-06')
})

test('a visit that is still running when the account is deleted stores nothing', async () => {
  const db = await memoryDatabase()
  await markDeleted(db, 'gone', Date.now())
  await recordVisit(db, 'gone', '2027-01-05')
  assert.equal(await lastVisit(db, 'gone'), undefined)
})

test('a failed write is tried again on the next request that day', async (t) => {
  const db = await memoryDatabase()
  const atomic = t.mock.method(db, 'atomic', async () => {
    throw new Error('connection lost')
  })
  await assert.rejects(recordVisit(db, 'retry', '2027-01-05'))
  atomic.mock.restore()
  await recordVisit(db, 'retry', '2027-01-05')
  assert.equal(await lastVisit(db, 'retry'), '2027-01-05')
})

test('a signed-in API request records today as the visit', async () => {
  const db = await memoryDatabase()
  const handle = createApiHandler({
    ...options,
    identify: async () => ({ owner: 'visitor', display: 'Visitor' }),
    connect: async () => db,
  })
  assert.equal((await handle(request())).status, 200)
  await until(async () => (await lastVisit(db, 'visitor')) === today())
})

test('a signed-out request writes nothing', async () => {
  let connects = 0
  const handle = createApiHandler({
    ...options,
    identify: async () => ({ owner: '', display: '' }),
    connect: async () => {
      connects++
      return memoryDatabase()
    },
  })
  assert.equal((await handle(request())).status, 401)
  assert.equal(connects, 0)
})

test('a failing visit record still returns the API response and logs only the error name', async (t) => {
  const db = await memoryDatabase()
  interceptVisits(db, () => Promise.reject(new TypeError('secret connection details')))
  const error = t.mock.method(console, 'error', () => {})
  const handle = createApiHandler({
    ...options,
    identify: async () => ({ owner: 'broken', display: 'Broken' }),
    connect: async () => db,
  })
  const response = await handle(request())
  assert.equal(response.status, 200)
  assert.equal((await response.json()).user, 'broken')
  await until(() => error.mock.callCount() === 1)
  assert.deepEqual(error.mock.calls[0].arguments, ['Tandem visit not recorded', 'TypeError'])
})

test('a stalled visit record does not hold up the response', { timeout: 10000 }, async () => {
  const db = await memoryDatabase()
  interceptVisits(db, () => new Promise(() => {}))
  const handle = createApiHandler({
    ...options,
    identify: async () => ({ owner: 'stalled', display: 'Stalled' }),
    connect: async () => db,
  })
  assert.equal((await handle(request())).status, 200)
})

test('the migration gives every existing user the migration day', async () => {
  const db = await memoryDatabase()
  // memoryDatabase ran the backfill on empty tables; run it again with data present.
  await db.atomic([
    sql`insert into tandem.sessions (owner, id, revision, updated) values ('writer', 's', 'r', 0)`,
    sql`insert into tandem.accounts (owner, id, sealed) values ('connected', 'a', 'x')`,
    sql`insert into tandem.usage (owner, day, tokens) values ('trier', current_date - 200, 1)`,
    sql`insert into tandem.members (owner, session, member, name, joined) values ('writer', 's', 'guest', 'Guest', 0)`,
    sql`insert into tandem.account_usage (owner, account, day) values ('disconnected', 'a', current_date)`,
    sql`drop table tandem.last_visit`,
  ])
  const migration = readFileSync('migrations/20261230090000_last_visit.sql', 'utf8')
  // PGlite's query() takes one statement at a time.
  await db.atomic(
    migration
      .split(/;\s*$/m)
      .filter((s) => s.trim())
      .map((s) => sql.raw(s)),
  )
  const [rows] = await db.atomic([
    sql`select owner, to_char(day, 'YYYY-MM-DD') = ${today()} as today from tandem.last_visit order by owner`,
  ])
  assert.deepEqual(
    rows.map((row) => [row.owner, row.today]),
    [
      ['connected', true],
      ['disconnected', true],
      ['guest', true],
      ['trier', true],
      ['writer', true],
    ],
  )
})
