import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import { invite, join, appendTurns } from '../server/sharing.ts'
import { publish } from '../server/public.ts'
import { deleteAccount } from '../server/deletion.ts'

const query = readFileSync('scripts/count-leftovers.sql', 'utf8')
const count = async (db) => {
  const [rows] = await db.atomic([sql.raw(query)])
  return Object.fromEntries(rows.map((row) => [row.what, Number(row.found)]))
}
const found = async (db) => Object.fromEntries(Object.entries(await count(db)).filter(([, n]) => n))
const forget = (db, id) => db.atomic([sql`delete from auth."user" where id=${id}`])
const turn = (id) => ({ id, author: 'You', text: 'Hello', time: 1 })

// Ada shares a session that Bea and Cal wrote in, and both her pages are public.
async function setup() {
  const db = await memoryDatabase()
  await db.atomic([
    sql`create schema auth`,
    sql`create table auth."user" (id text primary key)`,
    sql`insert into auth."user" values ('ada'),('bea'),('cal')`,
  ])
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Trip', team: [] },
    messages: [turn('t1')],
    versions: [{ number: 1, tag: 'Draft', time: 1, text: 'Porto' }],
  })
  const link = await invite(db, 'ada', 's1', 'Ada')
  for (const [id, name] of [['bea', 'Bea  Lee'], ['cal', 'Cal']]) {
    await join(db, id, name, link)
    await appendTurns(db, 'ada', 's1', id, name, [turn(id + '-t')])
  }
  await publish(db, 'ada', 's1', 'Ada Ray')
  await publish(db, 'ada', 's1', 'Ada Ray', 'document')
  return db
}

test('nothing is counted while everyone is there, and after a complete deletion', async () => {
  const db = await setup()
  assert.deepEqual(await found(db), { 'Accounts that exist': 3 })
  await deleteAccount(db, 'bea', { getUser: async () => ({ data: {}, error: null }), deleteUser: async () => ({}) })
  await forget(db, 'bea')
  // The deletion took the page down. The new one says "Former" for Bea.
  await publish(db, 'ada', 's1', 'Ada Ray')
  assert.deepEqual(await found(db), { 'Accounts that exist': 2 })
})

test('a name left in a message, a membership and a public page is counted', async () => {
  const db = await setup()
  await forget(db, 'bea')
  const page = 'Public pages that may show the name of a deleted account'
  assert.deepEqual(await found(db), {
    'Accounts that exist': 2,
    'Messages with the name and ID of a deleted account': 1,
    'Memberships of a deleted account': 1,
    [page]: 1,
  })
  // The page keeps the name when only the message lost it.
  await db.atomic([
    sql`delete from tandem.members where member='bea'`,
    sql`update tandem.turns set body=(body::jsonb || '{"by":"Former member","byId":"former-member"}')::text where id='bea-t'`,
  ])
  assert.deepEqual(await found(db), { 'Accounts that exist': 2, [page]: 1 })
})

test('public pages without a button to turn them off are counted', async () => {
  const db = await setup()
  await db.atomic([sql`delete from tandem.versions`])
  assert.deepEqual(await found(db), {
    'Accounts that exist': 3,
    'Public synthesis pages that the app cannot turn off': 1,
  })
  await db.atomic([sql`delete from tandem.sessions`])
  assert.deepEqual(await found(db), {
    'Accounts that exist': 3,
    'Public session pages that the app cannot turn off': 1,
    'Public synthesis pages that the app cannot turn off': 1,
  })
})

test('every table with an owner is counted, except the deletion marks', async () => {
  const db = await setup()
  await db.atomic([
    sql`insert into tandem.draft_images(owner,session,id,data) values ('ada','s1','img','')`,
    sql`insert into tandem.accounts(owner,id,sealed) values ('ada','openrouter','')`,
    sql`insert into tandem.challenges(owner,state,account,verifier,expires) values ('ada','state','openrouter','',1)`,
    sql`insert into tandem.usage(owner,day) values ('ada','2026-12-19')`,
    sql`insert into tandem.account_usage(owner,account,day) values ('ada','openrouter','2026-12-19')`,
    sql`insert into tandem.locks(owner,salt,hash) values ('ada','','')`,
    sql`insert into tandem.last_visit(owner,day) values ('ada','2026-12-19')`,
  ])
  await forget(db, 'ada')
  const [tables] = await db.atomic([
    sql`select table_name as name from information_schema.columns where table_schema='tandem' and column_name='owner' and table_name<>'deleted_users'`,
  ])
  const counts = await found(db)
  for (const { name } of tables) assert.ok(counts['Rows owned by a deleted account, in ' + name], name)
})
