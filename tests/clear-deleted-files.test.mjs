import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { readWorkspace, writeRecord } from '../server/database.ts'
import { clearDeletedFiles } from '../server/files.ts'

const [gone, marked, guest, kept] = ['a', 'b', 'c', 'd'].map((c) => c.repeat(16))
const file = (id) => ({ kind: 'file', id, name: id[0] + '.txt', text: 'BODY ' + id[0] })
const deleted = (id) => ({ kind: 'deleted', id, name: 'File deleted' })
const context = (ids) => JSON.stringify({ brief: 'Porto', files: ids.map(file) })
const turn = (id, attachments, extra) => ({
  id,
  author: 'You',
  text: 'See ' + gone,
  time: 1,
  attachments,
  ...extra,
})

// As a database looks when the files were deleted before #224.
async function setup() {
  const db = await memoryDatabase()
  const version = (number, text, ids) => ({
    number,
    tag: 'Draft',
    time: number,
    at: 1,
    text,
    context: context(ids),
  })
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: {
      title: 'Trip',
      gone: [gone],
      context: { brief: 'Porto', files: [file(kept)] },
      proposal: { text: 'New', context: context([gone, kept]) },
    },
    messages: [
      turn('t1', [deleted(marked), file(kept)]),
      turn('t2', [deleted(guest)], { by: 'Bea', byId: 'bea' }),
    ],
    versions: [
      version(1, 'One ![me](images/' + marked + ') end', [gone, marked, guest, kept]),
      version(2, 'Two', [kept]),
    ],
  })
  await writeRecord(db, 'bea', 's2', {
    revision: '',
    metadata: { title: 'Other', context: {} },
    messages: [turn('t1', [file(gone)])],
    versions: [version(1, 'Same id, never deleted here', [gone])],
  })
  const stored = async () =>
    JSON.stringify(
      await db.atomic([
        sql`select * from tandem.sessions order by owner`,
        sql`select * from tandem.turns order by seq`,
        sql`select * from tandem.versions order by owner,number`,
      ]),
    )
  return { db, stored }
}

test('a count changes nothing', async () => {
  const { db, stored } = await setup()
  const before = await stored()
  assert.deepEqual(await clearDeletedFiles(db), { sessions: 1, versions: 1, drafts: 1, skipped: 0 })
  assert.equal(await stored(), before)
})

test('only deleted files are cleared, and a second run finds none', async () => {
  const { db, stored } = await setup()
  const [other] = await readWorkspace(db, 'bea')
  const [old] = await readWorkspace(db, 'ada')
  assert.equal((await clearDeletedFiles(db, true)).versions, 1)
  const [s] = await readWorkspace(db, 'ada')
  const files = (v) => JSON.parse(v.context).files.map((f) => f.id)
  assert.equal(s.versions[0].text, 'One  end')
  assert.deepEqual(files(s.versions[0]), [guest, kept])
  assert.deepEqual(s.versions[1], old.versions[1])
  assert.deepEqual(files(s.metadata.proposal), [kept])
  assert.deepEqual(s.metadata.context, old.metadata.context)
  assert.deepEqual(s.messages, old.messages)
  // Open tabs must reload before they save.
  assert.notEqual(s.revision, old.revision)
  assert.deepEqual((await readWorkspace(db, 'bea'))[0], other)
  const after = await stored()
  assert.deepEqual(await clearDeletedFiles(db, true), { sessions: 0, versions: 0, drafts: 0, skipped: 0 })
  assert.equal(await stored(), after)
})

test('a session saved at the same moment is left for the next run', async () => {
  const { db } = await setup()
  let saved = false
  const atomic = async (queries) => {
    const rows = await db.atomic(queries)
    if (queries.length === 3 && !saved && rows[2].length === 2) {
      saved = true
      await db.atomic([sql`update tandem.sessions set revision='new' where id='s1'`])
    }
    return rows
  }
  assert.equal((await clearDeletedFiles({ ...db, atomic }, true)).skipped, 1)
  assert.equal((await clearDeletedFiles(db, true)).versions, 1)
})
