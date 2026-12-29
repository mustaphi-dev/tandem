import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { servePublic } from '../server/public.ts'

const token = 'a'.repeat(24)
const post = (db, body) =>
  servePublic(
    db,
    new Request('http://x/api/public/' + token + '/report', {
      method: 'POST',
      duplex: 'half',
      headers: { 'X-Tandem': '1' },
      body,
    }),
    token,
    'report',
  )

test('reading a report stops once it is too long', async () => {
  const db = await memoryDatabase()
  let sent = 0
  const body = new ReadableStream({
    pull(controller) {
      if (sent >= 200) return controller.close()
      sent++
      controller.enqueue(new Uint8Array(4096).fill(32))
    },
  })
  assert.equal((await post(db, body)).status, 400)
  assert.ok(sent < 10, 'read ' + sent + ' parts')
})

test('a normal report is saved, and one that is not JSON is refused', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const db = await memoryDatabase()
  await db.atomic([
    sql`insert into tandem.public_pages(owner,session,token,body,created) values ('ada','s1',${token},'{}',1)`,
  ])
  // The longest report people can write, in a script that takes three bytes a letter.
  const detail = '語'.repeat(1000)
  assert.equal((await post(db, JSON.stringify({ reason: 'other', detail }))).status, 200)
  const [[row]] = await db.atomic([sql`select reports from tandem.public_pages where token=${token}`])
  assert.equal(JSON.parse(row.reports)[0].detail, detail)
  for (const body of ['{', '', '[]']) assert.equal((await post(db, body)).status, 400)
})
