import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { readWorkspace, writeRecord } from '../server/database.ts'
import { applyShared, createWriter } from '../src/storage.ts'
import { freshSession } from '../src/workspace.js'
const settings = { owner: 'alice', display: 'Alice', secret: '' }
test('private records reject anonymous and cross-origin requests', async () => {
  const db = await memoryDatabase()
  assert.equal((await api.request('/api/workspace', {}, { ...settings, db, owner: '' })).status, 401)
  const res = await api.request(
    '/api/records/s',
    { method: 'PUT', headers: { origin: 'https://elsewhere.test', 'X-Tandem': '1' } },
    { ...settings, db },
  )
  assert.equal(res.status, 403)
  const proxied = await api.request(
    'http://127.0.0.1:3000/api/records/s',
    {
      method: 'PUT',
      headers: {
        origin: 'https://preview.amplify.app',
        'X-Tandem': '1',
        'Sec-Fetch-Site': 'same-origin',
        'Content-Type': 'application/json',
      },
      body: '{}',
    },
    { ...settings, db },
  )
  assert.notEqual(proxied.status, 403)
  const cross = await api.request(
    '/api/records/s',
    {
      method: 'PUT',
      headers: {
        origin: 'https://elsewhere.test',
        'X-Tandem': '1',
        'Sec-Fetch-Site': 'cross-site',
      },
    },
    { ...settings, db },
  )
  assert.equal(cross.status, 403)
})
test('session and version writes are atomic, owner-scoped, and protected from stale tabs', async () => {
  const db = await memoryDatabase()
  const first = {
    metadata: { title: 'One' },
    messages: [{ id: '1', text: 'Hello', author: 'You' }],
    versions: [],
    revision: '',
  }
  const { revision } = await writeRecord(db, 'alice', 's', first)
  await writeRecord(db, 'bob', 's', { ...first, metadata: { title: 'Bob' } })
  const append = {
    ...first,
    messages: [{ id: '2', text: 'Hello again', author: 'Gemini' }],
    versions: [{ number: 1, tag: 'Manual', text: '# One', time: 3 }],
    revision,
  }
  const { revision: next } = await writeRecord(db, 'alice', 's', append)
  assert.equal(
    await writeRecord(db, 'alice', 's', { ...append, messages: [{ id: '3', text: 'Stale' }] }),
    null,
  )
  await assert.rejects(
    writeRecord(db, 'alice', 's', {
      ...append,
      revision: next,
      metadata: { title: 'Must roll back' },
      // Too large for the column, so the last statement fails.
      versions: [{ ...append.versions[0], time: 1e30 }],
    }),
  )
  const [s] = await readWorkspace(db, 'alice')
  assert.equal(s.metadata.title, 'One')
  assert.equal(s.messages.length, 2)
  assert.equal(s.versions.length, 1)
  assert.equal(s.revision, next)
  await writeRecord(db, 'alice', 's', { metadata: null, revision: next, messages: [], versions: [] })
  assert.deepEqual(await readWorkspace(db, 'alice'), [])
  assert.equal((await readWorkspace(db, 'bob'))[0].metadata.title, 'Bob')
  assert.equal(await writeRecord(db, 'alice', 's', append), null)
})
test('typing coalesces into a single write and later saves send only new rows', async (t) => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(sentBody(options))
    return Response.json({ revision: 'saved' })
  })
  const writer = createWriter([], (message) => assert.equal(message, ''))
  const s = { id: 'one', input: '', messages: [{ id: '1' }], versions: [] }
  for (let i = 0; i < 100; i++) {
    s.input += 'a'
    writer.session(s)
  }
  assert.equal(requests.length, 0)
  await writer.flush()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].metadata.input.length, 100)
  s.messages.push({ id: '2' })
  writer.session(s)
  await writer.flush()
  assert.deepEqual(requests[1].messages, [{ id: '2' }])
  assert.equal(requests[1].revision, 'saved')
})
test('an editor save shares a model change and clears a finished review', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    bodies.push(sentBody(options))
    return Response.json({ saved: true })
  })
  const writer = createWriter(
    [
      {
        id: 's1',
        revision: '',
        metadata: { proposal: { text: 'old' }, workingDraft: 'Draft' },
        messages: [],
        versions: [],
      },
    ],
    (message) => assert.equal(message, ''),
  )
  const session = {
    id: 's1',
    guest: { owner: 'ada', name: 'Ada', role: 'view' },
    messages: [],
    versions: [],
    context: { brief: 'Plan', audience: '', constraints: '', format: 'Product brief' },
    team: [{ family: 'GPT', handle: 'GPT' }],
    roles: { GPT: { name: '', task: '' } },
    lead: 'GPT',
  }
  writer.modelsChanged(session)
  writer.session(session)
  await writer.flush()
  assert.equal(bodies.length, 0)
  session.guest.role = 'edit'
  writer.session(session)
  await writer.flush()
  assert.equal(bodies.length, 1)
  assert.equal(bodies[0].proposal, null)
  assert.equal(bodies[0].workingDraft, null)
  assert.equal(bodies[0].team, undefined)
  session.team = [{ family: 'Mistral', handle: 'Mistral' }]
  session.lead = 'Mistral'
  session.roles = { Mistral: { name: 'Editor', task: 'Edit' } }
  writer.modelsChanged(session)
  writer.session(session)
  await writer.flush()
  assert.equal(bodies[1].team[0].handle, 'Mistral')
  assert.equal(bodies[1].lead, 'Mistral')
  assert.equal(bodies[1].proposal, undefined)
  assert.equal(bodies[1].workingDraft, undefined)
})

test('a shared model change and a finished review reach editors, and viewers stay read-only', () => {
  const shared = (metadata) => ({ metadata, messages: [], versions: [], members: [], total: 0 })
  const models = {
    team: [{ family: 'GPT', handle: 'GPT' }],
    roles: { GPT: { name: 'Editor', task: 'Edit' } },
    lead: 'GPT',
    proposal: { text: 'June', number: 1, tag: 'Synthesis', time: 1, at: 0, context: '{}' },
    decisions: [null],
  }
  const editor = freshSession()
  editor.guest = { owner: 'ada', name: 'Ada', role: 'edit' }
  applyShared(editor, shared(models), { pending: true })
  assert.equal(editor.lead, 'GPT')
  assert.equal(editor.proposal, undefined)
  applyShared(editor, shared(models))
  assert.equal(editor.proposal.text, 'June')
  editor.team = [{ family: 'Mistral', handle: 'Mistral' }]
  editor.lead = 'Mistral'
  applyShared(editor, shared(models), { keepModels: true })
  assert.equal(editor.lead, 'Mistral')
  applyShared(editor, shared({ team: models.team, roles: models.roles, lead: 'GPT' }))
  assert.equal(editor.lead, 'GPT')
  assert.equal(editor.proposal, undefined)
  const viewer = freshSession()
  viewer.guest = { owner: 'ada', name: 'Ada', role: 'view' }
  applyShared(viewer, shared(models))
  assert.equal(viewer.lead, 'GPT')
  assert.equal(viewer.proposal, undefined)
  viewer.versions.push({ number: 9, tag: 'Restored v1', text: 'local', time: 9, at: 0, context: '{}' })
  viewer.workingDraft = 'notes'
  applyShared(viewer, shared(models))
  assert.equal(viewer.versions.length, 0)
  assert.equal(viewer.workingDraft, undefined)
  const invited = freshSession()
  invited.guest = { owner: 'ada', name: 'Ada', role: 'edit' }
  invited.versions = [
    { number: 1, tag: 'Draft', text: 'v1', time: 1, at: 0, context: '{}' },
    { number: 2, tag: 'Restored v1', text: 'old', time: 2, at: 0, context: '{}' },
    { number: 3, tag: 'Manual edit', text: 'new', time: 3, at: 0, context: '{}' },
  ]
  applyShared(invited, {
    ...shared({}),
    versions: [{ number: 1, tag: 'Draft', text: 'v1', time: 1, at: 0, context: '{}' }],
  })
  assert.deepEqual(
    invited.versions.map((version) => version.number),
    [1, 3],
  )
})

test('a guest save never uploads a restored version', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    bodies.push(sentBody(options))
    return Response.json({ saved: true })
  })
  const writer = createWriter(
    [{ id: 's1', revision: '', metadata: {}, messages: [], versions: [{ number: 1 }] }],
    () => {},
  )
  const session = {
    id: 's1',
    guest: { owner: 'ada', name: 'Ada', role: 'edit' },
    messages: [],
    versions: [
      { number: 1, tag: 'Draft', text: 'v1', time: 1 },
      { number: 2, tag: 'Restored v1', text: 'old', time: 2 },
      { number: 3, tag: 'Manual edit', text: 'new', time: 3 },
    ],
    context: { brief: 'Plan', audience: '', constraints: '', format: 'Product brief' },
  }
  writer.session(session)
  await writer.flush()
  assert.deepEqual(
    bodies[0].versions.map((version) => version.tag),
    ['Manual edit'],
  )
})

test('two large imports round-trip outside localStorage', async () => {
  const db = await memoryDatabase()
  for (const id of ['a', 'b'])
    await writeRecord(db, 'alice', id, {
      revision: '',
      metadata: { title: id },
      versions: [],
      messages: Array.from({ length: 800 }, (_, i) => ({
        id: String(i),
        text: 'é'.repeat(980),
        author: 'You',
      })),
    })
  const records = await readWorkspace(db, 'alice')
  assert.equal(records.length, 2)
  for (const record of records) assert.equal(record.messages.length, 800)
})
