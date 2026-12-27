import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { openWorkspace, createWriter } from '../src/storage.ts'
import { isUntouched, newSession, orderedSessions, preferences } from '../src/session.ts'
import { availableModels, prepareWorkspace, isReady } from '../src/library.js'
import { candidates, route } from '../src/models.ts'
import { runRound } from '../core/runner.ts'
import { exampleData, pairedSession } from './example-fixture.mjs'

test('preferences persist per owner, apply to new sessions, and leave existing work intact', async (t) => {
  const runtime = {
    owner: 'account-a',
    display: 'Original',
    db: await memoryDatabase(),
    secret: '',
    hosted: true,
  }
  t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, runtime))
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: { getItem: () => null },
    configurable: true,
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous)
    else delete globalThis.sessionStorage
  })
  const { db, records } = await openWorkspace()
  const writer = createWriter(records, (err) => assert.equal(err, ''))
  const existing = db.sessions[0]
  existing.input = 'Still writing'
  writer.session(existing)
  const defaults = { format: 'Action plan', mode: 'Parallel' }
  Object.assign(db, { name: 'Edited', defaults, timestamps: false, textSize: 'Large', helpSeen: true })
  writer.settings(db)
  await writer.flush()
  const loaded = await openWorkspace()
  assert.equal(loaded.hosted, true)
  assert.equal(loaded.db.name, 'Edited')
  // The format belongs to each session, so an old saved default is ignored.
  assert.deepEqual(preferences(loaded.db), {
    defaults: { mode: 'Parallel', format: 'Summary', lead: '' },
    timestamps: false,
    textSize: 'Large',
    pins: [],
    helpSeen: true,
    theme: 'System',
  })
  assert.deepEqual(loaded.db.sessions[0], existing)
  const s = newSession(loaded.db.defaults)
  assert.equal(s.mode, 'Parallel')
  assert.equal(s.context.format, 'Summary')
  assert.ok(isUntouched(s))
  s.mode = 'Co-create'
  assert.ok(!isUntouched(s))
  runtime.owner = 'account-b'
  const second = await openWorkspace()
  assert.equal(second.db.name, 'Original')
  assert.deepEqual(preferences(second.db), preferences())
  assert.ok(isUntouched(second.db.sessions[0]))
})

test('pinned chats stay above the rest without changing their order', () => {
  const older = { title: 'Older', updated: 1, messages: [{}], pinned: true }
  const newer = { title: 'Newer', updated: 3, messages: [{}] }
  const middle = { title: 'Middle', updated: 2, messages: [{}], pinned: true }
  const blank = {
    title: 'New session',
    updated: 9,
    messages: [],
    input: '',
    attachments: [],
    versions: [],
    team: [],
    context: { brief: '', constraints: '', audience: '', format: 'Product brief' },
    mode: 'Co-create',
  }
  assert.deepEqual(
    orderedSessions([newer, older, blank, middle]).map((s) => s.title),
    ['Middle', 'Older', 'Newer'],
  )
})

test('old settings and malformed preferences fall back independently', () => {
  assert.deepEqual(
    preferences({
      enter: false, // Older records can still contain this field.
      textSize: 'Tiny',
      timestamps: 1,
      defaults: { format: 'Custom', mode: 'constructor' },
    }),
    {
      textSize: 'Default',
      timestamps: true,
      defaults: { mode: 'Co-create', format: 'Summary', lead: '' },
      pins: [],
      helpSeen: false,
      theme: 'System',
    },
  )
})

test('retiring test profiles preserves conversations, roles and drafts without making them selectable', () => {
  const db = exampleData()
  const s = db.sessions[0]
  const { team, roles } = pairedSession()
  db.library = { team, roles }
  const before = structuredClone({ messages: s.messages, versions: s.versions, role: roles.GPT })
  s.input = '@GPT notes'
  prepareWorkspace(db)
  prepareWorkspace(db)
  const pool = availableModels(s, db.library)
  assert.equal(db.library.retired.length, 2)
  assert.deepEqual(db.library.retired[0].job, before.role)
  assert.deepEqual(s.messages, before.messages)
  assert.deepEqual(s.versions, before.versions)
  assert.equal(s.input, '@GPT notes')
  assert.deepEqual(s.team, [])
  assert.deepEqual(db.library.team, [])
  assert.equal(isReady(team[0], db.library), false)
  assert.deepEqual(candidates(pool, 'gpt'), [])
  assert.deepEqual(route(s, s.input).keys, [])
  assert.ok(pool.setup.some(({ agent, status }) => agent.family === 'GPT' && status === 'configure'))
})

test('the round runner cannot send unconfigured models to a provider or invent replies', async () => {
  const session = pairedSession()
  let sent = false
  const turns = await runRound(session, session.team, {
    signal: new AbortController().signal,
    live: async function* () {
      sent = true
      yield 'Unexpected'
    },
  })
  assert.equal(sent, false)
  assert.equal(turns.length, 2)
  for (const turn of turns) {
    assert.match(turn.error, /Connect a model/)
    assert.equal(turn.text, '')
  }
})
