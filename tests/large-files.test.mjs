// Files the app accepts can always be saved, in requests the server takes (#323, ADR-0067).
import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { readWorkspace, writeRecord } from '../server/database.ts'
import { invite, join } from '../server/sharing.ts'
import { tooMuch } from '../core/attachments.ts'
import { createWriter } from '../src/storage.ts'
import { beginEdit, commitDraft, synthesisState } from '../src/editor.ts'
import { dirty, freshSession, snapshot } from '../src/workspace.js'
import { formatOf } from '../core/files.ts'

// Code, with the quotes and line breaks that take more room in JSON. 4.9 MB in five files.
const line = 'const name = "value" // note\n'
const text = line.repeat(Math.floor(980_000 / line.length))
const hex = (n) => n.toString(16).padStart(16, '0')
const files = (from) => Array.from({ length: 5 }, (_, i) => ({ kind: 'file', id: hex(from + i), name: from + i + '.ts', text }))
const turn = (id, attachments) => ({ id, author: 'You', text: 'Read these', time: 1, attachments })

async function server(t, owner = 'ada') {
  const db = await memoryDatabase()
  const sizes = []
  const statuses = []
  let online = true
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (!online) throw new TypeError('Failed to fetch')
    const response = await api.request(path, init, { db, owner, display: owner, secret: '' })
    if (init?.body) {
      const plain = new Response(new Blob([init.body]).stream().pipeThrough(new DecompressionStream('gzip')))
      sizes.push((await plain.arrayBuffer()).byteLength)
    }
    statuses.push(response.status)
    return response
  })
  const problems = []
  const writer = createWriter([], (m) => m && problems.push(m))
  const settle = async () => {
    for (let i = 0; i < 12; i++) await writer.flush()
  }
  return { db, writer, settle, sizes, statuses, problems, connect: (on) => (online = on) }
}
const good = ({ problems, statuses, sizes }) => {
  assert.deepEqual(problems, [])
  assert.ok(statuses.every((s) => s === 200), statuses.join())
  assert.ok(Math.max(...sizes) < 8 * 1024 * 1024)
}

test('Shared context at its largest is saved with several syntheses, an edit and a proposal', async (t) => {
  const s = freshSession()
  s.context = { ...s.context, brief: 'Plan', files: files(1) }
  assert.equal(tooMuch(s.context.files), undefined)
  s.messages = [turn('m1')]
  for (let i = 1; i < 4; i++) snapshot(s, 'Draft ' + i, 'Draft')
  s.proposal = { ...s.versions[0], number: 9, text: 'Proposed' }
  beginEdit(s)
  s.workingDraft = 'My edit'
  const at = await server(t)
  at.writer.session(s)
  await at.settle()
  good(at)
  const [{ metadata, versions }] = await readWorkspace(at.db, 'ada')
  assert.equal(versions.length, 3)
  assert.deepEqual(metadata.context.files, s.context.files)
  assert.equal(metadata.workingDraft, 'My edit')
  // The text is in the session once.
  assert.ok(JSON.stringify([versions, metadata.draftBase, metadata.proposal]).length < 10_000)
})

test('the app still knows whether Shared context changed, also since a version in the old form', () => {
  for (const old of [false, true]) {
    const s = freshSession()
    s.context = { ...s.context, brief: 'Plan', format: 'PRD', files: files(1) }
    s.messages = [turn('m1')]
    const v = snapshot(s, 'Draft', 'Draft')
    if (old) v.context = JSON.stringify(s.context)
    assert.equal(formatOf(v), 'PRD')
    assert.equal(dirty(s), false)
    assert.equal(synthesisState(s), 'current')
    beginEdit(s)
    s.workingDraft = 'Edited'
    assert.ok(s.draftBase.context.length < 2000)
    commitDraft(s)
    assert.equal(dirty(s), false)
    const { files: before } = s.context
    s.context.files = before.slice(1)
    assert.equal(dirty(s), true)
    s.context.files = [...before.slice(1), { ...before[0], id: hex(77) }]
    assert.equal(dirty(s), true)
    s.context.files = before
    s.context.brief = 'Another plan'
    assert.equal(dirty(s), true)
  }
  const s = freshSession()
  s.messages = [turn('m1')]
  snapshot(s, 'Draft', 'Draft').context = 'not readable'
  assert.equal(dirty(s), true)
})

test('a whole session with files in every message and in Shared context is saved in parts', async (t) => {
  const s = freshSession()
  const photo = (n) => 'data:image/webp;base64,' + Buffer.from('RIFF0000WEBPVP8 ' + String(n).repeat(440_000)).toString('base64')
  s.messages = [turn('m1', files(10)), turn('m2', files(20)), turn('m3', files(30))]
  s.context = { ...s.context, files: files(40) }
  s.images = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [hex(50 + i), photo(i)]))
  s.messages[2].attachments.push(...Object.keys(s.images).map((id) => ({ kind: 'image', id, name: 'p' })))
  snapshot(s, 'Draft', 'Draft')
  const expected = structuredClone(s)
  const at = await server(t)
  at.writer.session(s)
  await at.settle()
  good(at)
  const [{ metadata, messages, versions }] = await readWorkspace(at.db, 'ada')
  assert.deepEqual(messages, expected.messages)
  assert.deepEqual(metadata.context, expected.context)
  assert.equal(versions.length, 1)
  assert.ok(Object.values(s.images).every((data) => data === ''), 'every photo was sent')
})

test('files added while offline keep the saved Shared context until their own turn', async (t) => {
  const s = freshSession()
  s.messages = [turn('m1')]
  s.context = { ...s.context, files: files(1).slice(0, 1) }
  const at = await server(t)
  at.writer.session(s)
  await at.settle()
  at.connect(false)
  s.messages.push(turn('m2', files(10)))
  s.context = { ...s.context, files: [...s.context.files, ...files(40).slice(0, 4)] }
  at.writer.session(s)
  await at.settle()
  assert.ok(at.problems.length)
  at.problems.length = 0
  at.connect(true)
  // Stop after the first request that goes through: what was saved before is still there.
  await at.writer.flush()
  const [half] = await readWorkspace(at.db, 'ada')
  assert.ok(half.metadata.context.files.some(({ id }) => id === hex(1)))
  await at.settle()
  good(at)
  const [{ metadata, messages }] = await readWorkspace(at.db, 'ada')
  assert.equal(messages.length, 2)
  assert.equal(metadata.context.files.length, 5)
})

test("a guest's messages that waited are sent in parts too", async (t) => {
  const at = await server(t, 'bea')
  const metadata = { title: 'Trip', shared: true, team: [], context: { brief: '' } }
  await writeRecord(at.db, 'ada', 's1', { revision: '', metadata, messages: [], versions: [] })
  await join(at.db, 'bea', 'Bea', await invite(at.db, 'ada', 's1', 'Ada'))
  const s = { ...freshSession(), id: 's1', guest: { owner: 'ada', name: 'Ada', role: 'edit' } }
  s.messages = [turn('g1', files(10)), turn('g2', files(20))]
  at.writer.session(s)
  await at.settle()
  good(at)
  const [{ messages }] = await readWorkspace(at.db, 'ada')
  assert.deepEqual(messages.map((m) => m.attachments.length), [5, 5])
})
