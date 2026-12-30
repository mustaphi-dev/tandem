import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { readWorkspace, writeRecord } from '../server/database.ts'
import { invite, join } from '../server/sharing.ts'
import { createWriter } from '../src/storage.ts'

const [doc, other] = ['a', 'b'].map((c) => c.repeat(16))
const file = (id, text) => ({ kind: 'file', id, name: text + '.txt', text })
const files = [file(doc, 'SECRET'), file(other, 'KEEP')]
const turn = (id) => ({ id, author: 'You', text: 'See ' + id, time: 1, attachments: files })
const picture = 'Plan ![x](images/' + doc + ')'
const version = (number, time) => ({
  number,
  tag: 'Draft',
  time,
  text: picture,
  cover: doc,
  context: JSON.stringify({ brief: '', files }),
})
const draft = {
  workingDraft: picture,
  proposal: version(9, 9),
  versions: [version(2, 2)],
  summary: { text: 'SECRET said so', through: 't1' },
}

async function setup({ context = { brief: '', files }, messages = [turn('t1')] } = {}) {
  const db = await memoryDatabase()
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Trip', shared: true, team: [], context },
    messages,
    versions: [],
  })
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  const call = async (owner, method, path, body) => {
    const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }
    const init = { method, headers, body: body && JSON.stringify(body) }
    const response = await api.request('/api/shared/ada/s1/' + path, init, {
      db,
      owner,
      display: owner,
      secret: '',
    })
    assert.equal(response.status, 200)
  }
  return { db, call, remove: () => call('ada', 'DELETE', 'files/' + doc) }
}
async function check(db) {
  const [{ metadata, messages, versions }] = await readWorkspace(db, 'ada')
  const stored = JSON.stringify([metadata, messages, versions])
  assert.doesNotMatch(stored, /SECRET/)
  assert.doesNotMatch(stored, new RegExp('images/' + doc))
  // The rest of the save is there.
  const [, late] = messages
  assert.deepEqual(late.attachments, [{ kind: 'deleted', id: doc, name: 'File deleted' }, files[1]])
  assert.equal(late.byId, 'bea')
  assert.equal(metadata.workingDraft, 'Plan ')
  for (const v of [versions[0], metadata.proposal]) {
    assert.equal(v.text, 'Plan ')
    assert.equal(v.cover, false)
    assert.deepEqual(JSON.parse(v.context).files, [files[1]])
  }
}

test('a deleted file does not come back with a save that arrives after the delete', async () => {
  const { db, call, remove } = await setup()
  await remove()
  await call('bea', 'POST', 'draft', draft)
  await call('bea', 'POST', 'turns', { name: 'Bea', messages: [turn('late')] })
  await check(db)
})

test('a deleted file does not come back with a save that the delete overtakes', async () => {
  for (const first of ['draft', 'turns']) {
    const { db, call, remove } = await setup()
    // The delete runs after the save has read the session and before it writes.
    const atomic = db.atomic
    let reads = 0
    db.atomic = async (queries) => {
      const result = await atomic(queries)
      if (result[0]?.[0]?.metadata && ++reads === 1) await remove()
      return result
    }
    const saves = {
      draft: () => call('bea', 'POST', 'draft', draft),
      turns: () => call('bea', 'POST', 'turns', { name: 'Bea', messages: [turn('late')] }),
    }
    await saves[first]()
    await saves[first === 'draft' ? 'turns' : 'draft']()
    assert.ok(reads > 1)
    await check(db)
  }
})

test('a delete also takes the copies that a save stores while it runs', async () => {
  const { db, call, remove } = await setup()
  const atomic = db.atomic
  let reads = 0
  db.atomic = async (queries) => {
    const result = await atomic(queries)
    // The save runs after the delete has read the session and before it writes.
    if (queries.length === 4 && result[0][0]?.revision && ++reads === 1) {
      // Only a message, because a draft also changes the session's own record.
      await call('bea', 'POST', 'turns', { name: 'Bea', messages: [turn('late')] })
    }
    return result
  }
  await remove()
  assert.equal(reads, 2)
  await call('bea', 'POST', 'draft', draft)
  await check(db)
})

test('two deletes at once do not bring back each other’s file', async () => {
  const { db, call, remove } = await setup()
  await call('bea', 'POST', 'turns', { name: 'Bea', messages: [turn('late')] })
  const atomic = db.atomic
  let reads = 0
  db.atomic = async (queries) => {
    const result = await atomic(queries)
    // Bea deletes one file from her message while Ada is deleting the other.
    if (queries.length === 4 && result[0][0]?.revision && ++reads === 1)
      await call('bea', 'DELETE', 'files/' + other)
    return result
  }
  await remove()
  const [{ messages }] = await readWorkspace(db, 'ada')
  assert.deepEqual(
    messages[1].attachments.map((a) => a.kind),
    ['deleted', 'deleted'],
  )
})

test('an owner’s tab that has not heard of the deleted file cannot save it back', async () => {
  for (const overtaken of [false, true]) {
    const { db, call } = await setup({ context: { brief: '' }, messages: [] })
    await call('bea', 'POST', 'turns', { name: 'Bea', messages: [turn('t1')] })
    const [{ revision }] = await readWorkspace(db, 'ada')
    const remove = () => call('bea', 'DELETE', 'files/' + doc)
    if (overtaken) {
      // The delete runs after the save has read the list and before it writes.
      const atomic = db.atomic
      let reads = 0
      db.atomic = async (queries) => {
        const result = await atomic(queries)
        if (result[0]?.[0] && 'gone' in result[0][0] && ++reads === 1) await remove()
        return result
      }
    } else await remove()
    const saved = await writeRecord(db, 'ada', 's1', {
      revision,
      metadata: {
        title: 'New title',
        shared: true,
        context: { brief: '', files },
        attachments: files,
        ...draft,
        versions: undefined,
      },
      // Editing a message repeats its files.
      messages: [{ ...turn('late'), byId: 'bea' }],
      versions: draft.versions,
    })
    assert.ok(saved.revision)
    const [{ metadata }] = await readWorkspace(db, 'ada')
    assert.equal(metadata.title, 'New title')
    assert.deepEqual(metadata.gone, [doc])
    assert.deepEqual([metadata.attachments, metadata.context.files], [[files[1]], [files[1]]])
    assert.equal(metadata.summary, undefined)
    await check(db)
    // The list is still there for the next late save.
    await call('bea', 'POST', 'turns', { name: 'Bea', messages: [turn('later')] })
    await check(db)
  }
})

test('a guest’s tab that has heard of the deleted file can save a new summary', async (t) => {
  const { db, remove } = await setup()
  await remove()
  t.mock.method(globalThis, 'fetch', (path, init) =>
    api.request(path, init, { db, owner: 'bea', display: 'Bea', secret: '' }),
  )
  const metadata = { title: 'Trip', guest: { owner: 'ada', name: 'Ada', role: 'edit' } }
  let error
  const writer = createWriter(
    [{ id: 's1', revision: '', metadata, messages: [], versions: [] }],
    (e) => (error = e),
  )
  const s = { id: 's1', ...metadata, messages: [], versions: [], summary: { text: 'New', through: 't1' } }
  const saved = async () => (await readWorkspace(db, 'ada'))[0].metadata.summary?.text
  for (const [gone, summary] of [
    [undefined, undefined],
    [[doc], 'New'],
  ]) {
    writer.session(Object.assign(s, { gone }))
    await writer.flush()
    assert.equal(error, '')
    assert.equal(await saved(), summary)
  }
})
