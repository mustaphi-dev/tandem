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

const none = { sessions: 0, versions: 0, drafts: 0, pictures: 0, left: 0, leftIn: [], skipped: 0, unreadable: [] }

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
  assert.deepEqual(await clearDeletedFiles(db), { ...none, sessions: 1, versions: 1, drafts: 1, left: 1, leftIn: ['ada/s1'] })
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
  assert.deepEqual(await clearDeletedFiles(db, true), { ...none, left: 1, leftIn: ['ada/s1'] })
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

// One session of ada's whose version 1 holds all four files.
async function session(db, id, metadata, messages = []) {
  const text = 'One ![me](images/' + marked + ') end'
  const only = { number: 1, tag: 'Draft', time: 1, at: 1, text, context: context([gone, marked, guest, kept]) }
  await writeRecord(db, 'ada', id, {
    revision: '',
    metadata: { title: id, context: {}, ...metadata },
    messages,
    versions: [only],
  })
}
const left = async (db, id) => {
  const s = (await readWorkspace(db, 'ada')).find((s) => s.id === id)
  return JSON.parse(s.versions[0].context).files.map((f) => f.id)
}

test('a file that is still somewhere is never cleared, whatever a message says', async () => {
  const db = await memoryDatabase()
  const all = [gone, marked, guest, kept]
  const marks = turn('m', [deleted(marked)])
  await session(db, 'message', { gone: [marked] }, [turn('t', [file(marked)]), marks])
  await session(db, 'box', { attachments: [file(marked)] }, [marks])
  await session(db, 'context', { context: { files: [file(marked)] } }, [marks])
  await session(db, 'picture', { images: { [marked]: '' } }, [marks])
  // A mark in a model's name could come from a guest.
  await session(db, 'model', {}, [turn('m', [deleted(marked)], { author: 'GPT' })])
  assert.deepEqual(await clearDeletedFiles(db, true), none)
  for (const id of ['message', 'box', 'context', 'picture', 'model']) assert.deepEqual(await left(db, id), all)
})

test('a deleted file that a guest sent is left and counted, also when the owner deleted it', async () => {
  // A guest can also send a message under another name, as an imported one.
  for (const sent of [{}, { author: 'GPT', manual: true }]) {
    const db = await memoryDatabase()
    await session(db, 's', { gone: [guest] }, [turn('t', [deleted(guest)], { byId: 'bea', ...sent })])
    assert.deepEqual(await clearDeletedFiles(db, true), { ...none, left: 1, leftIn: ['ada/s'] })
    assert.ok((await left(db, 's')).includes(guest))
  }
})

test('a session that cannot be read is named and left, and the others are still cleared', async () => {
  const db = await memoryDatabase()
  await session(db, 'a', { gone: [gone] })
  await session(db, 'b', { gone: 5 })
  await session(db, 'c', { gone: [gone], context: { files: {} } })
  await session(db, 'd', { gone: [gone] }, [turn('t', [null])])
  await session(db, 'e', { gone: [gone] })
  await session(db, 'f', { gone: [gone] })
  await db.atomic([sql`update tandem.versions set body='{"text":"PRIVATE' where session='e'`])
  const found = await clearDeletedFiles(db, true)
  assert.deepEqual(found, { ...none, sessions: 2, versions: 2, unreadable: ['ada/b', 'ada/c', 'ada/d', 'ada/e'] })
  await db.atomic([sql`delete from tandem.versions where session='e'`])
  for (const id of ['a', 'f']) assert.ok(!(await left(db, id)).includes(gone))
  for (const id of ['b', 'c', 'd']) assert.ok((await left(db, id)).includes(gone))
})

test('the rest of the session’s record is kept exactly as it was', async () => {
  const db = await memoryDatabase()
  const title = 'odd \ud800 \0 title'
  await session(db, 's', { gone: [gone], title, proposal: { text: 'New', context: context([gone]) } })
  assert.equal((await clearDeletedFiles(db, true)).drafts, 1)
  assert.equal((await readWorkspace(db, 'ada'))[0].metadata.title, title)
})

test('a photo that a guest deleted goes, and one that anything still names stays', async () => {
  const db = await memoryDatabase()
  const at = (id) => ({ byId: 'bea', attachments: [deleted(id)] })
  await writeRecord(db, 'ada', 's', {
    revision: '',
    metadata: { title: 'S', context: {}, images: { [kept]: '' } },
    messages: [
      turn('t1', [], { ...at(guest), text: '' }),
      turn('t2', [], { ...at(kept), text: '' }),
      turn('t3', [], { ...at(marked), text: '' }),
      turn('t4', [], { ...at(gone), text: '' }),
      turn('t5', [{ kind: 'image', id: gone, name: 'Still here' }], { text: '' }),
    ],
    versions: [{ number: 1, tag: 'Draft', time: 1, text: '![x](images/' + marked + ')' }],
  })
  // The last one is a new picture that no message names yet.
  for (const id of [guest, kept, marked, gone, 'e'.repeat(16)])
    await db.atomic([sql`insert into tandem.draft_images(owner,session,id,data) values ('ada','s',${id},'x')`])
  const ids = async () =>
    (await db.atomic([sql`select id from tandem.draft_images order by id`]))[0].map((row) => row.id[0]).join('')
  assert.equal((await clearDeletedFiles(db)).pictures, 1)
  assert.equal(await ids(), 'abcde')
  assert.equal((await clearDeletedFiles(db, true)).pictures, 1)
  assert.equal(await ids(), 'abde')
})
