import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { canDelete, savedFiles, savedSyntheses } from '../core/files.ts'
import { buildPrompt } from '../core/prompt.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { readWorkspace, writeRecord } from '../server/database.ts'
import { appendTurns, invite, join } from '../server/sharing.ts'
import { applyShared, openWorkspace } from '../src/storage.ts'
import { Store } from '../src/store.ts'

const [doc, photo, theirs, other] = ['a', 'b', 'c', 'd'].map((c) => c.repeat(16))
const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const file = (id, text = 'SECRET body') => ({ kind: 'file', id, name: 'plan.txt', text })
const image = { kind: 'image', id: photo, name: 'me.png' }
const turn = (id, attachments, x = {}) => ({
  id,
  author: 'You',
  text: 'See ' + id,
  time: 1,
  attachments,
  ...x,
})

async function setup() {
  const db = await memoryDatabase()
  const { revision } = await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: {
      title: 'Trip',
      team: [{ handle: 'GPT', family: 'GPT' }],
      images: { [photo]: '' },
      draftCover: photo,
      workingDraft: 'Intro ![me](images/' + photo + ') end',
      summary: { text: 'They sent plan.txt', through: 't1' },
      context: { brief: 'Porto', files: [file(doc), file(other, 'keep me')] },
    },
    uploads: { [photo]: pixel },
    messages: [turn('t1', [file(doc), image]), turn('t2', [file(other, 'keep me')])],
    versions: [
      { number: 1, tag: 'Draft', time: 1, text: 'See ![me](images/' + photo + ').', cover: photo },
    ],
  })
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  await appendTurns(db, 'ada', 's1', 'bea', 'Bea', [turn('t3', [file(theirs, 'BEA body')])])
  const as = (owner) => ({ db, owner, display: owner, secret: 'x' })
  const remove = (user, id, path = '/api/shared/ada/s1/files/' + id) =>
    api.request(path, { method: 'DELETE', headers: { 'X-Tandem': '1' } }, as(user))
  // Everything stored, as text, so nothing can hide.
  const stored = async () => {
    const rows = await db.atomic(
      ['sessions', 'turns', 'versions', 'draft_images'].map(
        (t) => sql`select * from ${sql.raw('tandem.' + t)}`,
      ),
    )
    return JSON.stringify(rows)
  }
  return { db, revision, remove, stored, as }
}

// Ada's session with only what `record` says, shared with Bea and Cal.
async function shared(record = {}) {
  const db = await memoryDatabase()
  const { metadata, ...rest } = record
  const team = [{ handle: 'GPT', family: 'GPT' }]
  const blank = { revision: '', messages: [], versions: [] }
  await writeRecord(db, 'ada', 's1', { ...blank, metadata: { title: 'Trip', team, context: {}, ...metadata }, ...rest })
  for (const name of ['Bea', 'Cal'])
    await join(db, name.toLowerCase(), name, await invite(db, 'ada', 's1', 'Ada'))
  const init = { method: 'DELETE', headers: { 'X-Tandem': '1' } }
  const remove = (user, id) =>
    api.request('/api/shared/ada/s1/files/' + id, init, { db, owner: user, display: user, secret: 'x' })
  const stored = async () => JSON.stringify(await readWorkspace(db, 'ada'))
  return { db, remove, stored }
}

test('deleting a file removes its contents everywhere and leaves the rest', async () => {
  const { db, remove, stored } = await setup()
  assert.match(await stored(), /SECRET body/)
  assert.equal((await remove('ada', doc)).status, 200)
  const left = await stored()
  assert.doesNotMatch(left, /SECRET body/)
  assert.match(left, /keep me[\s\S]*BEA body|BEA body[\s\S]*keep me/)
  const [{ messages, metadata }] = await readWorkspace(db, 'ada')
  assert.deepEqual(messages[0].attachments, [{ kind: 'deleted', id: doc, name: 'File deleted' }, image])
  assert.equal(messages[0].text, 'See t1')
  assert.deepEqual(
    metadata.context.files.map((f) => f.id),
    [other],
  )
  assert.equal(metadata.context.brief, 'Porto')
  assert.equal(metadata.summary, undefined)
  assert.deepEqual(metadata.gone, [doc])
  assert.equal((await remove('ada', doc)).status, 404)
})

test('deleting a photo also clears it from drafts, saved versions and covers', async () => {
  const { db, remove, stored } = await setup()
  assert.equal((await remove('ada', photo)).status, 200)
  assert.doesNotMatch(await stored(), /iVBOR|images\/b/)
  const [{ metadata, versions }] = await readWorkspace(db, 'ada')
  assert.equal(metadata.workingDraft, 'Intro  end')
  assert.equal(metadata.draftCover, false)
  assert.deepEqual(metadata.images, {})
  assert.deepEqual([versions[0].text, versions[0].cover], ['See .', false])
})

test('a tab opened before the delete cannot put the file back', async () => {
  const { db, revision, remove, stored } = await setup()
  const next = (await (await remove('ada', doc)).json()).revision
  const stale = {
    metadata: { title: 'Trip', context: { files: [file(doc)] } },
    messages: [turn('t1', [file(doc)])],
    versions: [],
  }
  assert.equal(await writeRecord(db, 'ada', 's1', { revision, ...stale }), null)
  assert.doesNotMatch(await stored(), /SECRET body/)
  // The tab that deleted it carries on, and a message already saved is never written again.
  assert.ok(
    await writeRecord(db, 'ada', 's1', { ...stale, revision: next, metadata: { title: 'Trip' } }),
  )
  assert.doesNotMatch(await stored(), /SECRET body/)
})

test('a guest deletes only what they sent, and strangers delete nothing', async () => {
  const { db, revision, remove, stored } = await setup()
  assert.equal((await remove('bea', doc)).status, 403)
  assert.equal((await remove('cal', doc)).status, 404)
  assert.equal((await remove('ada', 'x')).status, 404)
  assert.match(await stored(), /SECRET body/)
  assert.equal((await remove('bea', theirs)).status, 200)
  assert.doesNotMatch(await stored(), /BEA body/)
  // The owner's open tab can still save.
  const [record] = await readWorkspace(db, 'ada')
  assert.equal(record.revision, revision)
  // The owner can delete a guest's file.
  const again = await setup()
  assert.equal((await again.remove('ada', theirs)).status, 200)
})

test('a tab that is already open drops the file on its next check', async () => {
  const s = {
    messages: [turn('t1', [file(doc)])],
    versions: [],
    team: [],
    roles: {},
    context: { brief: '', files: [file(doc)] },
  }
  const metadata = { gone: [doc] }
  applyShared(s, { metadata, messages: [], versions: [], members: [], role: 'owner', total: 1 })
  assert.doesNotMatch(JSON.stringify(s), /SECRET/)
  assert.equal(s.messages[0].attachments[0].kind, 'deleted')
})

test('a guest’s edit to Shared context keeps the owner’s files', async () => {
  const { db, as } = await setup()
  const context = { brief: 'Lisbon', audience: '', constraints: '', format: 'Summary' }
  const init = { method: 'POST', headers: { 'X-Tandem': '1' }, body: JSON.stringify({ context }) }
  assert.equal((await api.request('/api/shared/ada/s1/draft', init, as('bea'))).status, 200)
  const [{ metadata }] = await readWorkspace(db, 'ada')
  assert.equal(metadata.context.brief, 'Lisbon')
  assert.equal(metadata.context.files.length, 2)
})

test('the list shows each file once, the newest first', () => {
  const s = (id, messages, x = {}) => ({ id, title: id, updated: 1, messages, context: {}, ...x })
  const sessions = [
    s('one', [turn('t1', [file(doc), image]), turn('t2', [{ kind: 'deleted', id: other, name: 'x' }])]),
    s(
      'two',
      [turn('t3', [file(other), { ...image, id: theirs, from: photo }], { time: 5, byId: 'bea' })],
      {
        guest: { owner: 'bea', name: 'Bea', role: 'view' },
        images: { [other]: '' },
      },
    ),
  ]
  const files = savedFiles(sessions)
  assert.deepEqual(
    files.map((copies) => copies.map((f) => f.item.id)),
    [
      [doc, other],
      [photo, theirs],
    ],
  )
  assert.equal(canDelete(files[0][0], 'ada'), true)
  assert.equal(canDelete(files[0][1], 'ada'), false)
  assert.equal(canDelete(files[0][1], 'bea'), true)
  // Someone else's later message that repeats the ID does not take the button away.
  const copied = [...sessions[1].messages, turn('t4', [file(other)], { byId: 'cal' })]
  const [copy] = savedFiles([{ ...sessions[1], messages: copied }]).find(([f]) => f.item.id === other)
  assert.deepEqual([canDelete(copy, 'bea'), canDelete(copy, 'cal'), canDelete(copy, 'ada')], [true, true, false])
})

test('models are told a file was deleted, and nothing about it', () => {
  const s = {
    messages: [turn('t1', [{ kind: 'deleted', id: doc, name: 'File deleted' }])],
    versions: [],
    team: [{ handle: 'GPT', family: 'GPT' }],
    roles: {},
    mode: 'Co-create',
    context: { brief: '', audience: '', constraints: '', format: 'Summary' },
  }
  assert.match(buildPrompt(s, s.team[0]), /\[File deleted\]/)
})

test('the latest synthesis of each session is listed, and AI text stays marked after an edit', () => {
  const v = (number, tag, text, x = {}) => ({ number, tag, text, at: 1, time: number, context: '', ...x })
  const s = (title, versions, messages = []) => ({
    id: title,
    title,
    versions,
    messages,
    context: { format: 'Summary' },
  })
  const reply = [{ author: 'GPT', text: 'Hi' }]
  const list = savedSyntheses([
    s('None', []),
    s('Edited', [
      v(1, 'Synthesis · @GPT', '# Old'),
      v(2, 'Manual edit', '# Porto plan\n\nGo', { context: '{"format":"Action plan"}' }),
    ]),
    s('Mine', [v(1, 'Manual edit', 'No heading')], reply),
    s('Takeaways', [v(1, 'Combined takeaways', '# T')], reply),
    s('Brief only', [v(1, 'Combined takeaways', '# B', { at: 0 })]),
  ])
  assert.deepEqual(
    list.map((d) => [d.name, d.format, d.version.number, d.ai]),
    [
      ['Porto plan', 'Action plan', 2, true],
      ['Mine', 'Summary', 1, false],
      ['T', 'Summary', 1, true],
      ['B', 'Summary', 1, false],
    ],
  )
})

test('deleting a file clears the copies of Shared context kept with the synthesis', async () => {
  const db = await memoryDatabase()
  const context = { brief: 'Porto', files: [file(doc), { ...file(other, 'keep me'), name: 'other.txt' }] }
  const copy = JSON.stringify(context)
  const version = (number) => ({ number, tag: 'Synthesis', time: number, at: 1, text: 'Plan', context: copy })
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Trip', context, draftBase: { at: 1, context: copy }, proposal: version(3) },
    messages: [],
    // Old versions may have no readable context.
    versions: [version(1), { ...version(2), context: 'notes on ' + doc }],
  })
  const response = await api.request(
    '/api/shared/ada/s1/files/' + doc,
    { method: 'DELETE', headers: { 'X-Tandem': '1' } },
    { db, owner: 'ada', display: 'ada', secret: 'x' },
  )
  assert.equal(response.status, 200)
  const [{ metadata, versions }] = await readWorkspace(db, 'ada')
  assert.doesNotMatch(JSON.stringify([metadata, versions]), /SECRET body|plan\.txt/)
  const left = JSON.stringify(metadata.context)
  assert.match(left, /keep me/)
  // Still equal, so the synthesis is not shown as out of date.
  for (const kept of [versions[0], metadata.draftBase, metadata.proposal]) assert.equal(kept.context, left)
  assert.deepEqual([versions[0].text, versions[1].context], ['Plan', 'notes on ' + doc])
})

test('a guest’s delete changes their own message and no other copy of the file', async () => {
  const copies = {
    shared: { metadata: { context: { brief: '', files: [file(doc)] } } },
    waiting: { metadata: { attachments: [file(doc)] } },
    picture: { metadata: { images: { [doc]: '' } } },
    draft: { metadata: { draftBase: { at: 0, context: JSON.stringify({ files: [file(doc)] }) } } },
    review: { metadata: { proposal: { text: 'P', context: JSON.stringify({ files: [file(doc)] }) } } },
    version: {
      versions: [
        { number: 1, tag: 'Draft', time: 1, text: 'V', context: JSON.stringify({ files: [file(doc)] }) },
      ],
    },
    message: { messages: [turn('t1', [file(doc)])] },
  }
  for (const [place, record] of Object.entries(copies)) {
    const { db, remove } = await shared(record)
    await appendTurns(db, 'ada', 's1', 'bea', 'Bea', [turn('t9', [file(doc, 'BEA')])])
    const [before] = await readWorkspace(db, 'ada')
    assert.equal((await remove('bea', doc)).status, 200, place)
    const [after] = await readWorkspace(db, 'ada')
    const own = before.messages.find((m) => m.id === 't9')
    own.attachments = [{ kind: 'deleted', id: doc, name: 'File deleted' }]
    assert.deepEqual(after, before, place)
    // The owner still can.
    assert.equal((await remove('ada', doc)).status, 200, place)
  }
})

test('a guest’s photo goes for good when they delete it, and nobody else’s does', async () => {
  const [hers, same, free] = ['1', '2', '3'].map((c) => c.repeat(16))
  const pic = (id) => ({ kind: 'image', id, name: 'me.png' })
  const { db, remove } = await shared({
    metadata: { images: { [photo]: '' } },
    uploads: { [photo]: pixel },
    messages: [turn('t1', [image])],
  })
  const env = (owner) => ({ db, owner, display: owner, secret: 'x' })
  const at = '/api/shared/ada/s1/images/'
  const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }
  const open = async (id) => (await api.request(at + id, {}, env('cal'))).status
  const send = async (user, id, pictures) => {
    await appendTurns(db, 'ada', 's1', user, user, [turn(id, pictures.map(pic))])
    for (const p of pictures)
      await api.request(at + p, { method: 'POST', headers, body: JSON.stringify({ data: pixel }) }, env(user))
  }
  await send('bea', 'b1', [hers, same, free])
  await send('bea', 'b2', [hers])
  // Names of other people's pictures in a guest's message.
  await send('cal', 'c1', [same, photo])
  assert.equal((await remove('bea', hers)).status, 200)
  assert.equal(await open(hers), 404)
  assert.ok((await readWorkspace(db, 'ada'))[0].metadata.gone.includes(hers), 'open tabs drop it')
  assert.equal((await remove('cal', same)).status, 200)
  assert.equal((await remove('cal', photo)).status, 200)
  assert.deepEqual([await open(same), await open(photo), await open(free)], [200, 200, 200])
  // Now nothing else names it.
  assert.equal((await remove('bea', same)).status, 200)
  assert.equal(await open(same), 404)
})

test('one guest cannot delete another’s file, or stop them from deleting it', async () => {
  const { db, remove, stored } = await shared()
  await appendTurns(db, 'ada', 's1', 'bea', 'Bea', [turn('t1', [file(doc, 'BEA body')])])
  assert.equal((await remove('cal', doc)).status, 403)
  const odd = [
    turn('t2', [file(doc, 'CAL')]),
    turn('t3', [file(doc, 'CAL')], { author: 'GPT' }),
    // What a guest could store before attachments were checked.
    turn('t4', [null, { id: doc }]),
    turn('t5', { id: doc }),
  ]
  await appendTurns(db, 'ada', 's1', 'cal', 'Cal', odd)
  assert.equal((await remove('bea', doc)).status, 200)
  assert.doesNotMatch(await stored(), /BEA body/)
  assert.match(await stored(), /CAL/)
  assert.equal((await remove('ada', doc)).status, 200)
  assert.doesNotMatch(await stored(), /CAL/)
})

test('a file that only its sender had is dropped from open tabs too', async () => {
  const { db, remove } = await setup()
  assert.equal((await remove('bea', theirs)).status, 200)
  assert.deepEqual((await readWorkspace(db, 'ada'))[0].metadata.gone, [theirs])
})

// The app as `owner` has it open, against the real API.
async function openApp(t, db, owner) {
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, hidden: false, getElementById: () => null },
    sessionStorage: { getItem: () => null, setItem() {} },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  const env = { db, owner, display: owner, secret: 'x' }
  t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, env))
  const store = new Store(await openWorkspace())
  t.after(() => clearTimeout(store.timer))
  return store
}
test('after a guest’s delete, their open tab does not save the file’s summary back', async (t) => {
  const summary = { text: 'They sent SECRET', through: 't1' }
  const context = { brief: '', audience: '', constraints: '', format: 'Summary' }
  const metadata = { shared: true, roles: {}, mode: 'Co-create', summary, context }
  const { db } = await shared({ metadata })
  await appendTurns(db, 'ada', 's1', 'bea', 'Bea', [turn('t1', [file(doc, 'SECRET')])])
  const store = await openApp(t, db, 'bea')
  const s = store.db.sessions.find((s) => s.id === 's1')
  assert.equal(s.summary.text, summary.text)
  s.attachments = [file(doc, 'SECRET')]
  await store.deleteFile(savedFiles([s])[0])
  assert.deepEqual(s.attachments, [])
  s.context = { ...s.context, brief: 'New' }
  store.save(s)
  await store.writer.flush()
  const [saved] = await readWorkspace(db, 'ada')
  assert.equal(saved.metadata.context.brief, 'New')
  assert.doesNotMatch(JSON.stringify(saved), /SECRET/)
})

test('an owner’s open tab drops a file that a guest deleted, also after it saved without knowing', async (t) => {
  const context = { brief: '', audience: '', constraints: '', format: 'Summary' }
  const { db, remove } = await shared({ metadata: { shared: true, roles: {}, mode: 'Co-create', context } })
  await appendTurns(db, 'ada', 's1', 'bea', 'Bea', [turn('t1', [file(doc, 'SECRET')])])
  const store = await openApp(t, db, 'ada')
  const s = store.db.sessions.find((s) => s.id === 's1')
  store.db.active = 's1'
  assert.equal((await remove('bea', doc)).status, 200)
  store.input('typing')
  store.save(s)
  await store.writer.flush()
  assert.equal(store.error || '', '')
  await store.poll()
  assert.equal(s.messages[0].attachments[0].kind, 'deleted')
  assert.deepEqual((await readWorkspace(db, 'ada'))[0].metadata.gone, [doc])
})

test('cancelling an edit does not put a deleted file back in the message box', async (t) => {
  const context = { brief: '', audience: '', constraints: '', format: 'Summary' }
  const { db } = await shared({
    metadata: { roles: {}, mode: 'Co-create', context },
    messages: [turn('t1')],
  })
  const store = await openApp(t, db, 'ada')
  const s = store.db.sessions.find((s) => s.id === 's1')
  store.db.active = 's1'
  s.attachments = [file(doc, 'SECRET'), file(other, 'KEEP')]
  store.save(s)
  await store.writer.flush()
  const [copies] = savedFiles([{ ...s, messages: [turn('box', [file(doc, 'SECRET')])] }])
  store.edit(s.messages[0])
  await store.deleteFile(copies.map((copy) => ({ ...copy, session: s })))
  store.cancelEdit()
  await store.writer.flush()
  assert.deepEqual(s.attachments, [file(other, 'KEEP')])
  const [saved] = await readWorkspace(db, 'ada')
  assert.doesNotMatch(JSON.stringify(saved), /SECRET/)
  assert.match(JSON.stringify(saved), /KEEP/)
})
