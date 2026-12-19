import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import { deleteAccount, emailHash, purgeDeletionRecords } from '../server/deletion.ts'

const KEY = 'test-key'
process.env.TANDEM_EMAIL_HASH_KEY = KEY
const EMAIL = 'Ada.Lovelace+tandem@Example.com'
const SIGNED_UP = '2026-03-04T05:06:07.000Z'

// A user with a session and two days of included-model usage (10 + 15 tokens).
async function seed(db, owner) {
  await writeRecord(db, owner, owner + '-s', {
    revision: '',
    metadata: { title: 'Plan', team: [] },
    messages: [{ id: owner + '-t', author: 'You', text: 'hello', time: 1 }],
    versions: [],
  })
  await db.atomic([
    sql`insert into tandem.usage(owner,day,tokens) values (${owner},'2026-12-18',10),(${owner},'2026-12-19',15)`,
  ])
}
// getUser answers from `users` (by id), else 404 USER_NOT_FOUND; deleteUser takes queued results.
function fakeAdmin(users = {}, deleteResults = []) {
  const calls = { getUser: [], deleteUser: [] }
  return {
    calls,
    async getUser({ id }) {
      calls.getUser.push(id)
      const user = users[id]
      if (user instanceof Error) throw user
      if (user?.error) return { data: { user: null }, error: user.error }
      if (!user)
        return {
          data: { user: null },
          error: { status: 404, code: 'USER_NOT_FOUND' },
        }
      return { data: { user: { id, ...user } }, error: null }
    },
    async deleteUser({ userId }) {
      calls.deleteUser.push(userId)
      return deleteResults.shift() ?? { data: { success: true }, error: null }
    },
  }
}
const records = async (db) =>
  (
    await db.atomic([
      sql`select email_hash, signed_up::text, deleted::text, tokens_used::int, days_used from tandem.deletion_records order by signed_up`,
    ])
  )[0]
const today = async (db) =>
  (await db.atomic([sql`select (now() at time zone 'utc')::date::text as d`]))[0][0].d
const sessions = async (db, owner) =>
  (await db.atomic([sql`select id from tandem.sessions where owner=${owner}`]))[0]
async function setup(owner = 'u-ada-1', user = { email: EMAIL, createdAt: SIGNED_UP }) {
  const db = await memoryDatabase()
  await seed(db, owner)
  return { db, admin: fakeAdmin({ [owner]: user }) }
}
const quiet = (t) => {
  const logged = []
  t.mock.method(console, 'warn', (...args) => logged.push(args.join(' ')))
  t.mock.method(console, 'error', (...args) => logged.push(args.join(' ')))
  return logged
}
const withEnv = (t, name, value) => {
  const previous = process.env[name]
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
  t.after(() => {
    if (previous === undefined) delete process.env[name]
    else process.env[name] = previous
  })
}

test('one record with the hash, dates and usage totals, and no other columns', async () => {
  const { db, admin } = await setup()
  assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'deleted')
  const [columns] = await db.atomic([
    sql`select column_name from information_schema.columns where table_schema='tandem' and table_name='deletion_records' order by ordinal_position`,
  ])
  assert.deepEqual(
    columns.map((c) => c.column_name),
    ['email_hash', 'signed_up', 'deleted', 'tokens_used', 'days_used'],
  )
  const [row] = await records(db)
  assert.deepEqual(row, {
    email_hash: emailHash('ada.lovelace@example.com', KEY),
    signed_up: (await db.atomic([sql`select ${SIGNED_UP}::timestamptz::text as t`]))[0][0].t,
    deleted: await today(db),
    tokens_used: 25,
    days_used: 2,
  })
  assert.match(row.email_hash, /^[0-9a-f]{64}$/)
  assert.deepEqual(await sessions(db, 'u-ada-1'), [])
})

test('neither the email nor the user id is anywhere in the database afterwards', async () => {
  const { db, admin } = await setup()
  await deleteAccount(db, 'u-ada-1', admin)
  const [tables] = await db.atomic([
    sql`select table_name from information_schema.tables where table_schema='tandem'`,
  ])
  assert.ok(tables.some((t) => t.table_name === 'deletion_records'))
  for (const { table_name } of tables) {
    const [rows] = await db.atomic([
      sql`select t::text as row from ${sql.raw('tandem.' + table_name)} t`,
    ])
    for (const { row } of rows)
      for (const needle of ['ada.lovelace', 'example.com', 'u-ada-1'])
        assert.ok(!row.toLowerCase().includes(needle), `${needle} in ${table_name}: ${row}`)
  }
})

test('a retry after auth_failed leaves exactly one record', async (t) => {
  quiet(t)
  const db = await memoryDatabase()
  await seed(db, 'u-ada-1')
  const admin = fakeAdmin({ 'u-ada-1': { email: EMAIL, createdAt: SIGNED_UP } }, [
    { data: { success: false }, error: { status: 500, code: 'X' } },
  ])
  assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'auth_failed')
  const first = await records(db)
  assert.equal(first.length, 1)
  assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'deleted')
  assert.deepEqual(await records(db), first)
})

test('running it again never removes a record', async () => {
  const { db, admin } = await setup()
  await deleteAccount(db, 'u-ada-1', admin)
  const once = await records(db)
  // The second run finds the sign-in user gone (404) and records nothing new.
  assert.equal(await deleteAccount(db, 'u-ada-1', fakeAdmin()), 'deleted')
  assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'deleted')
  assert.deepEqual(await records(db), once)
})

test('a sign-up date in a form JS reads but Postgres does not is still recorded', async () => {
  const createdAt = new Date(SIGNED_UP).toString() // 'Wed Mar 04 2026 ... (Coordinated Universal Time)'
  const { db, admin } = await setup('u-ada-1', { email: EMAIL, createdAt })
  assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'deleted')
  const [[row]] = await db.atomic([
    sql`select signed_up = ${SIGNED_UP}::timestamptz as same from tandem.deletion_records`,
  ])
  assert.equal(row.same, true)
})

test('two accounts with the same email give two records with the same hash', async () => {
  const db = await memoryDatabase()
  await seed(db, 'u-1')
  await seed(db, 'u-2')
  const admin = fakeAdmin({
    'u-1': { email: 'ada@example.com', createdAt: '2026-12-01T10:00:00Z' },
    'u-2': {
      email: 'ADA+again@example.com',
      createdAt: '2026-12-01T11:00:00Z',
    },
  })
  await deleteAccount(db, 'u-1', admin)
  await deleteAccount(db, 'u-2', admin)
  const rows = await records(db)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].email_hash, rows[1].email_hash)
  assert.notEqual(rows[0].signed_up, rows[1].signed_up)
})

test('the hash ignores case, surrounding spaces and a +tag, and depends on the key', () => {
  const base = emailHash('ada@example.com', KEY)
  for (const email of ['Ada@Example.com ', 'ada+x@example.com', ' ADA+x+y@EXAMPLE.COM'])
    assert.equal(emailHash(email, KEY), base, email)
  assert.notEqual(emailHash('bea@example.com', KEY), base)
  assert.notEqual(emailHash('ada@other.com', KEY), base)
  assert.notEqual(emailHash('ada@example.com', 'other-key'), base)
})

test('the hash treats composed and decomposed accents alike, and keeps a leading + local part whole', () => {
  // 'é' as one code point (NFC) and as 'e' plus a combining accent (NFD).
  assert.equal(emailHash('jos\u00e9@example.com', KEY), emailHash('jose\u0301@example.com', KEY))
  const domain = emailHash('@example.com', KEY)
  for (const email of ['+@example.com', '+a@example.com', '+b@example.com'])
    assert.notEqual(emailHash(email, KEY), domain, email)
  assert.notEqual(emailHash('+a@example.com', KEY), emailHash('+b@example.com', KEY))
})

test('a sign-in user that is already gone: no record, and the deletion goes ahead', async () => {
  const db = await memoryDatabase()
  await seed(db, 'u-ada-1')
  const admin = fakeAdmin()
  assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'deleted')
  assert.deepEqual(await records(db), [])
  assert.deepEqual(await sessions(db, 'u-ada-1'), [])
  assert.deepEqual(admin.calls.deleteUser, ['u-ada-1'])
})

test('any other getUser failure deletes nothing and throws', async () => {
  for (const failure of [
    { error: { status: 500, code: 'INTERNAL' } },
    { error: { status: 404, code: 'NOT_FOUND' } },
    { error: { status: undefined, code: 'unsignable_base_url' } },
    new TypeError('fetch failed'),
  ]) {
    const { db, admin } = await setup('u-ada-1', failure)
    await assert.rejects(deleteAccount(db, 'u-ada-1', admin), Error)
    assert.equal((await sessions(db, 'u-ada-1')).length, 1)
    assert.deepEqual(await records(db), [])
    assert.deepEqual(admin.calls.deleteUser, [])
  }
})

test('no key, email or sign-up date: no record, the deletion goes ahead, the log has no ids', async (t) => {
  for (const [why, key, user] of [
    ['key unset', undefined, { email: EMAIL, createdAt: SIGNED_UP }],
    ['key empty', '', { email: EMAIL, createdAt: SIGNED_UP }],
    ['key only whitespace', ' \n', { email: EMAIL, createdAt: SIGNED_UP }],
    ['no email', KEY, { createdAt: SIGNED_UP }],
    ['no createdAt', KEY, { email: EMAIL }],
    ['bad createdAt', KEY, { email: EMAIL, createdAt: 'yesterday' }],
  ]) {
    await t.test(why, async (t) => {
      const logged = quiet(t)
      withEnv(t, 'TANDEM_EMAIL_HASH_KEY', key)
      const { db, admin } = await setup('u-ada-1', user)
      assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'deleted')
      assert.deepEqual(await records(db), [])
      assert.deepEqual(await sessions(db, 'u-ada-1'), [])
      assert.equal(logged.length, 1)
      assert.match(logged[0], /^Tandem deletion record skipped: /)
      for (const id of ['u-ada-1', 'ada', 'example']) assert.ok(!logged[0].includes(id), logged[0])
      // Without a key there is nothing to record, so the auth service is not asked.
      assert.deepEqual(admin.calls.getUser, key?.trim() ? ['u-ada-1'] : [])
    })
  }
})

test('a key with surrounding whitespace hashes like the trimmed key', async (t) => {
  withEnv(t, 'TANDEM_EMAIL_HASH_KEY', KEY + '\n')
  const { db, admin } = await setup()
  await deleteAccount(db, 'u-ada-1', admin)
  const [row] = await records(db)
  assert.equal(row.email_hash, emailHash('ada.lovelace@example.com', KEY))
})

// Rows inserted directly, `months` and `days` before today (UTC).
async function aged(db, hash, months, days) {
  await db.atomic([
    sql`insert into tandem.deletion_records values (${hash}, now(),
      ((now() at time zone 'utc')::date - make_interval(months => ${months}, days => ${days}))::date, 1, 1)`,
  ])
}
const hashes = async (db) => (await records(db)).map((r) => r.email_hash).sort()

test('the purge keeps 12 months exactly, removes a day older, and keeps held ones until the hold is cleared', async () => {
  const db = await memoryDatabase()
  await aged(db, 'exactly-12-months', 12, 0)
  await aged(db, 'a-day-older', 12, 1)
  await aged(db, 'recent', 0, 0)
  await aged(db, 'held-and-old', 24, 0)
  await db.atomic([sql`insert into tandem.holds(email_hash) values ('held-and-old')`])
  await purgeDeletionRecords(db)
  assert.deepEqual(await hashes(db), ['exactly-12-months', 'held-and-old', 'recent'])
  await db.atomic([sql`delete from tandem.holds where email_hash='held-and-old'`])
  await purgeDeletionRecords(db)
  assert.deepEqual(await hashes(db), ['exactly-12-months', 'recent'])
})

test('skipHeld: a held account is left whole; without a hold, or by default, it is deleted and recorded', async () => {
  const { db, admin } = await setup()
  await seed(db, 'u-bea-2')
  const users = {
    'u-ada-1': { email: EMAIL, createdAt: SIGNED_UP },
    'u-bea-2': { email: 'bea@example.com', createdAt: SIGNED_UP },
  }
  const both = fakeAdmin(users)
  await db.atomic([
    sql`insert into tandem.holds(email_hash) values (${emailHash('ada.lovelace@example.com', KEY)})`,
  ])
  const [before] = await db.atomic([sql`select owner, day, tokens from tandem.usage order by 1, 2`])
  assert.equal(await deleteAccount(db, 'u-ada-1', both, { skipHeld: true }), 'held')
  assert.deepEqual(both.calls.deleteUser, [])
  assert.deepEqual(await records(db), [])
  assert.deepEqual(
    (await db.atomic([sql`select owner, day, tokens from tandem.usage order by 1, 2`]))[0],
    before,
  )

  assert.equal(await deleteAccount(db, 'u-bea-2', both, { skipHeld: true }), 'deleted')
  assert.equal(await deleteAccount(db, 'u-ada-1', admin), 'deleted')
  assert.deepEqual(both.calls.deleteUser, ['u-bea-2'])
  assert.deepEqual(admin.calls.deleteUser, ['u-ada-1'])
  assert.equal((await records(db)).length, 2)
  assert.deepEqual(await sessions(db, 'u-ada-1'), [])
})

test('node server/deletion.ts hash <email> prints the hash under the key from the environment', () => {
  const run = (env, ...args) =>
    spawnSync(process.execPath, ['server/deletion.ts', 'hash', ...args], {
      env: { PATH: process.env.PATH, ...env },
      encoding: 'utf8',
    })
  const ok = run({ TANDEM_EMAIL_HASH_KEY: KEY }, ' Ada+x@Example.com')
  assert.equal(ok.status, 0, ok.stderr)
  assert.equal(ok.stdout, emailHash('ada@example.com', KEY) + '\n')
  const newline = run({ TANDEM_EMAIL_HASH_KEY: KEY + '\n' }, 'ada@example.com')
  assert.equal(newline.stdout, ok.stdout)
  const noKey = run({}, 'ada@example.com')
  assert.equal(noKey.status, 1)
  assert.equal(noKey.stdout, '')
  assert.match(noKey.stderr, /Usage/)
})
