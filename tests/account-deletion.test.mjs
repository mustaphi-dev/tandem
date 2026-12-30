import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import {
  invite,
  join,
  leave,
  removeMember,
  stopSharing,
  appendTurns,
  readShared,
  memberships,
} from '../server/sharing.ts'
import { deleteFile } from '../server/files.ts'
import { deleteAccount, authAdmin } from '../server/deletion.ts'
import { publish } from '../server/public.ts'
import { markDeleted, isDeleted } from '../server/tombstone.ts'

// Each test file runs in its own process, so this reaches only these tests. Deletion records
// themselves are tested in deletion-record.test.mjs.
process.env.TANDEM_EMAIL_HASH_KEY = 'test-key'
const user = (id) => ({ id, email: id + '@example.com', createdAt: '2026-01-01T00:00:00.000Z' })
const turn = (id, author = 'You') => ({ id, author, text: 'text of ' + id, time: 1 })
const session = (messages) => ({
  revision: '',
  metadata: { title: 'Plan', team: [] },
  messages,
  versions: [{ number: 1, tag: 'Draft', time: 1, text: 'v1' }],
})
// Rows in every table for each user, and each one a member of the other's shared session.
async function setup() {
  const db = await memoryDatabase()
  for (const user of ['ada', 'bea', 'cal']) {
    await writeRecord(db, user, user + '-s', session([turn(user + '-t1'), turn(user + '-t2', 'kimi')]))
    await db.atomic([
      sql`insert into tandem.draft_images(owner,session,id,data) values (${user},${user + '-s'},'img','data:image/png;base64,AA==')`,
      sql`insert into tandem.accounts(owner,id,sealed) values (${user},'openrouter','sealed')`,
      sql`insert into tandem.challenges(owner,state,account,verifier,expires) values (${user},'state','openrouter','verifier',1)`,
      sql`insert into tandem.usage(owner,day,tokens) values (${user},'2026-12-19',10)`,
      sql`insert into tandem.account_usage(owner,account,day,tokens) values (${user},'openrouter','2026-12-19',10)`,
      sql`insert into tandem.locks(owner,salt,hash) values (${user},'salt','hash')`,
      sql`insert into tandem.last_visit(owner,day) values (${user},'2026-12-19')`,
      sql`insert into tandem.public_pages(token,owner,session,created,body) values (${user + '-page'},${user},${user + '-s'},1,'{}')`,
      sql`insert into tandem.public_documents(token,owner,session,created,body) values (${user + '-doc'},${user},${user + '-s'},1,'{}')`,
    ])
  }
  const adaLink = await invite(db, 'ada', 'ada-s', 'Ada plan')
  const beaLink = await invite(db, 'bea', 'bea-s', 'Bea plan')
  await join(db, 'bea', 'Bea', adaLink)
  await join(db, 'ada', 'Ada', beaLink)
  await appendTurns(db, 'ada', 'ada-s', 'bea', 'Bea', [turn('bea-in-ada')])
  await appendTurns(db, 'bea', 'bea-s', 'ada', 'Ada', [turn('ada-in-bea')])
  return db
}
// Every table keyed by owner, except the deleted_users tombstone, which must outlive the data
// (ADR-0007; tested on its own below).
const tables = async (db) =>
  (
    await db.atomic([
      sql`select table_name from information_schema.columns where table_schema='tandem' and column_name='owner' and table_name<>'deleted_users' order by 1`,
    ])
  )[0].map((r) => String(r.table_name))
// Every row of every tandem table, for exact before-and-after comparisons.
async function dump(db) {
  const all = {}
  for (const table of await tables(db))
    [all[table]] = await db.atomic([sql`select * from ${sql.raw('tandem.' + table)} t order by t::text`])
  return all
}
const fakeAdmin = (results) => {
  const calls = []
  return {
    calls,
    async getUser({ id }) {
      return { data: { user: user(id) }, error: null }
    },
    async deleteUser(params) {
      calls.push(params)
      const next = results.shift() ?? { data: { success: true }, error: null }
      if (next instanceof Error) throw next
      return next
    },
  }
}
const failure = (status, code = 'X') => ({ data: { success: false }, error: { status, code } })
const quiet = (t) => t.mock.method(console, 'error', () => {})

test('every tandem table holds nothing of the deleted user afterwards', async () => {
  const db = await setup()
  const before = await dump(db)
  // The seed covers every table, so a table added later without a delete fails here.
  for (const [table, rows] of Object.entries(before))
    assert.ok(
      rows.some((r) => r.owner === 'ada'),
      'no seed row for ada in ' + table,
    )
  assert.equal(await deleteAccount(db, 'ada', fakeAdmin([])), 'deleted')
  for (const [table, rows] of Object.entries(await dump(db))) {
    assert.deepEqual(
      rows.filter((r) => r.owner === 'ada'),
      [],
      table,
    )
    if (table === 'members')
      assert.deepEqual(
        rows.filter((r) => r.member === 'ada'),
        [],
      )
  }
})

test('other users rows are untouched, apart from the deleted user in them', async () => {
  const db = await setup()
  const before = await dump(db)
  await deleteAccount(db, 'ada', fakeAdmin([]))
  const after = await dump(db)
  for (const table of Object.keys(before)) {
    // Bea's public page quotes Ada, so it comes down with Ada's account (ADR-0026).
    const quoted = (r) => table.startsWith('public_') && r.owner === 'bea'
    const expected = before[table].filter((r) => r.owner !== 'ada' && r.member !== 'ada' && !quoted(r))
    const strip = (rows) => rows.map((r) => (r.id === 'ada-in-bea' ? { ...r, body: '' } : r))
    assert.deepEqual(strip(after[table]), strip(expected), table)
  }
})

test('A1: a shared session the user owns is deleted with everyone’s turns in it', async () => {
  const db = await setup()
  assert.deepEqual(
    (await memberships(db, 'bea')).map((m) => m.session),
    ['ada-s'],
  )
  await deleteAccount(db, 'ada', fakeAdmin([]))
  assert.equal(await readShared(db, 'ada', 'ada-s', 'bea'), null)
  assert.deepEqual(await memberships(db, 'bea'), [])
  const [turns] = await db.atomic([sql`select id from tandem.turns where id='bea-in-ada'`])
  assert.deepEqual(turns, [])
})

test('B1: the user’s turns in other sessions stay, authored by "Former member"', async () => {
  const db = await setup()
  const shown = async () =>
    (await readShared(db, 'bea', 'bea-s', 'bea')).messages.find((m) => m.id === 'ada-in-bea')
  assert.equal((await shown()).by, 'Ada')
  await deleteAccount(db, 'ada', fakeAdmin([]))
  const kept = await shown()
  assert.equal(kept.text, 'text of ada-in-bea')
  assert.equal(kept.by, 'Former member')
  assert.equal(kept.byId, 'former-member')
  const [[row]] = await db.atomic([sql`select body from tandem.turns where id='ada-in-bea'`])
  assert.ok(!Object.values(JSON.parse(String(row.body))).some((v) => v === 'ada' || v === 'Ada'))
  // The session's other turns keep their order and content.
  const ids = (await readShared(db, 'bea', 'bea-s', 'bea')).messages.map((m) => m.id)
  assert.deepEqual(ids, ['bea-t1', 'bea-t2', 'ada-in-bea'])
})

test('data is deleted before the sign-in user', async () => {
  const db = await setup()
  const admin = {
    ...fakeAdmin([]),
    async deleteUser({ userId }) {
      const [left] = await db.atomic([sql`select 1 from tandem.sessions where owner=${userId}`])
      assert.deepEqual(left, [])
      return { data: { success: true }, error: null }
    },
  }
  assert.equal(await deleteAccount(db, 'ada', admin), 'deleted')
})

test('a failed data step changes nothing and leaves the sign-in user', async () => {
  const db = await setup()
  const before = await dump(db)
  const admin = fakeAdmin([])
  const broken = { ...db, atomic: () => Promise.reject(new Error('connection lost')) }
  await assert.rejects(deleteAccount(broken, 'ada', admin), /connection lost/)
  assert.deepEqual(admin.calls, [])
  assert.deepEqual(await dump(db), before)
})

test('when the auth step fails the data is gone, and a retry finishes the job', async (t) => {
  quiet(t)
  const db = await setup()
  const admin = fakeAdmin([failure(500), new TypeError('fetch failed')])
  assert.equal(await deleteAccount(db, 'ada', admin), 'auth_failed')
  const afterFirst = await dump(db)
  assert.deepEqual(
    afterFirst.sessions.filter((r) => r.owner === 'ada'),
    [],
  )
  assert.equal(await deleteAccount(db, 'ada', admin), 'auth_failed')
  assert.equal(await deleteAccount(db, 'ada', admin), 'deleted')
  assert.deepEqual(admin.calls, [{ userId: 'ada' }, { userId: 'ada' }, { userId: 'ada' }])
  assert.deepEqual(await dump(db), afterFirst)
})

test('running it twice is safe: an auth user already gone counts as deleted', async () => {
  const db = await setup()
  const admin = fakeAdmin([{ data: { success: true }, error: null }, failure(404, 'USER_NOT_FOUND')])
  assert.equal(await deleteAccount(db, 'ada', admin), 'deleted')
  const once = await dump(db)
  assert.equal(await deleteAccount(db, 'ada', admin), 'deleted')
  assert.deepEqual(await dump(db), once)
})

test('the real admin client sends signed get-user and remove-user requests to the backend’s /auth', async (t) => {
  const db = await setup()
  const requests = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    requests.push({
      url: request.url,
      auth: request.headers.get('authorization'),
      body: await request.text(),
    })
    return Response.json(request.url.includes('/get-user') ? { user: user('ada') } : { success: true })
  })
  const previous = process.env.AMPLIFY_BACKEND_URL
  process.env.AMPLIFY_BACKEND_URL = 'http://localhost:9999/'
  t.after(() => {
    if (previous === undefined) delete process.env.AMPLIFY_BACKEND_URL
    else process.env.AMPLIFY_BACKEND_URL = previous
  })
  assert.equal(await deleteAccount(db, 'ada', authAdmin()), 'deleted')
  assert.deepEqual(
    requests.map((r) => r.url),
    ['http://localhost:9999/auth/admin/get-user?id=ada', 'http://localhost:9999/auth/admin/remove-user'],
  )
  for (const r of requests) assert.match(r.auth, /^AWS4-HMAC-SHA256 /)
  assert.deepEqual(JSON.parse(requests[1].body), { userId: 'ada' })
  const [records] = await db.atomic([sql`select count(*)::int as n from tandem.deletion_records`])
  assert.deepEqual(records, [{ n: 1 }])
})

test('a 404 that is not "user not found" is not counted as deleted', async (t) => {
  quiet(t)
  const db = await setup()
  const admin = fakeAdmin([failure(404, 'NOT_FOUND'), failure(404, null)])
  assert.equal(await deleteAccount(db, 'ada', admin), 'auth_failed')
  assert.equal(await deleteAccount(db, 'ada', admin), 'auth_failed')
})

test('an empty owner is refused before anything is deleted', async () => {
  const db = await setup()
  const before = await dump(db)
  const admin = fakeAdmin([])
  for (const owner of ['', undefined, null])
    await assert.rejects(deleteAccount(db, owner, admin), /owner/)
  assert.deepEqual(admin.calls, [])
  assert.deepEqual(await dump(db), before)
})

test("deletion keeps its own tombstone and leaves other users' tombstones alone (ADR-0007)", async () => {
  const db = await setup()
  const now = Date.now()
  await markDeleted(db, 'ada', now)
  await markDeleted(db, 'bea', now)
  assert.equal(await deleteAccount(db, 'ada', fakeAdmin([])), 'deleted')
  assert.equal(await isDeleted(db, 'ada', now), true)
  assert.equal(await isDeleted(db, 'bea', now), true)
})

// The test database has one connection, so it cannot run two transactions at once. A run on Postgres
// is in the PR for #262. These check that the lock comes first and takes every session it must.
const text = (query) => query.queryChunks.map((chunk) => chunk?.value?.join('') ?? '?').join('')
const lock = /^\s*select [^;]* from tandem\.sessions [^;]* for update\s*$/
test('the deletion first locks every session with the person in it', async () => {
  const db = await setup()
  // Bea has left Cal's session, and a message of hers is still there.
  await join(db, 'bea', 'Bea', await invite(db, 'cal', 'cal-s', 'Cal plan'))
  await appendTurns(db, 'cal', 'cal-s', 'bea', 'Bea', [turn('bea-in-cal')])
  await leave(db, 'cal', 'cal-s', 'bea')
  await writeRecord(db, 'cal', 'other', session([]))
  // Bea joined this one and has not written yet: a first message could be on its way.
  await writeRecord(db, 'cal', 'quiet', session([]))
  await join(db, 'bea', 'Bea', await invite(db, 'cal', 'quiet', 'Quiet plan'))
  const atomic = db.atomic
  let locked
  db.atomic = async (queries) => {
    const results = await atomic(queries)
    if (queries.length > 5) {
      assert.match(text(queries[0]), lock)
      locked ??= results[0]
    }
    return results
  }
  assert.equal(await deleteAccount(db, 'bea', fakeAdmin([])), 'deleted')
  assert.deepEqual(
    locked.map((row) => row.id),
    ['ada-s', 'bea-s', 'cal-s', 'quiet'],
  )
  const { messages } = await readShared(db, 'cal', 'cal-s', 'cal')
  assert.equal(messages.at(-1).by, 'Former member')
})

test('someone who is deleted while they join does not stay in the session', async () => {
  const db = await setup()
  const link = await invite(db, 'cal', 'cal-s', 'Cal plan')
  const atomic = db.atomic
  let reads = 0
  db.atomic = async (queries) => {
    const results = await atomic(queries)
    // The deletion runs after the join has read the link and before it writes.
    if (++reads === 1) {
      await markDeleted(db, 'bea', Date.now())
      await deleteAccount(db, 'bea', fakeAdmin([]))
    }
    return results
  }
  await join(db, 'bea', 'Bea', link)
  assert.doesNotMatch(JSON.stringify(await dump(db)), /"Bea"|"bea"/)
})

test('leaving, removing someone and stopping sharing wait for a message that is being stored', async () => {
  for (const end of [leave, removeMember, stopSharing]) {
    const db = await setup()
    const atomic = db.atomic
    const first = []
    db.atomic = (queries) => {
      first.push(text(queries[0]))
      return atomic(queries)
    }
    await end(db, 'ada', 'ada-s', 'bea')
    assert.equal(first.length, 1)
    assert.match(first[0], lock, end.name)
  }
})

test('publishing and inviting wait for an account deletion', async () => {
  const db = await setup()
  await writeRecord(db, 'ada', 'plan', session([turn('m')]))
  const atomic = db.atomic
  let first
  db.atomic = (queries) => {
    first = text(queries[0])
    return atomic(queries)
  }
  for (const kind of ['session', 'document']) {
    assert.ok(await publish(db, 'ada', 'plan', 'Ada', kind))
    assert.match(first, lock, kind)
  }
  assert.ok(await invite(db, 'ada', 'plan', 'Plan'))
  assert.match(first, / from tandem\.sessions [^;]* for key share /)
})

test('a guest who deletes a file while their account goes does not get their name back', async () => {
  const db = await setup()
  const id = 'c'.repeat(16)
  await appendTurns(db, 'ada', 'ada-s', 'bea', 'Bea', [
    { ...turn('with-file'), attachments: [{ kind: 'file', id, name: 'plan', text: 'x' }] },
  ])
  // Another copy, so the guest's delete leaves the session row as it was.
  await db.atomic([
    sql`update tandem.versions set body=${JSON.stringify({ number: 1, tag: 'Draft', time: 1, text: `![x](images/${id})` })} where owner='ada' and session='ada-s'`,
  ])
  const atomic = db.atomic
  let gone = false
  db.atomic = async (queries) => {
    const results = await atomic(queries)
    // The account goes after the file delete has read the messages and before it writes them.
    if (!gone && queries.length === 4) {
      gone = true
      await deleteAccount(db, 'bea', fakeAdmin([]))
    }
    return results
  }
  await deleteFile(db, 'ada', 'ada-s', 'bea', id)
  assert.equal(gone, true)
  assert.doesNotMatch(JSON.stringify(await dump(db)), /"Bea"|"bea"|\\"bea\\"/)
})
