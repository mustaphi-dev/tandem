import test from 'node:test'
import assert from 'node:assert/strict'
import { openWorkspace } from '../src/storage.ts'
import { greeting, isUntouched } from '../src/session.ts'
import { freshSession, add, role } from '../src/workspace.js'
import { addMember, candidates } from '../src/models.ts'
import { availableModels, prepareWorkspace } from '../src/library.js'

test('a fresh login has no history, selected team or configured profiles', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.equal(path, '/api/workspace')
    return Response.json({ display: 'Jordan Chen', records: [] })
  })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: { getItem: () => 'unrelated-session' },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous)
    else delete globalThis.sessionStorage
  })
  const { db } = await openWorkspace()
  assert.deepEqual(db.accounts, [])
  assert.deepEqual(db.library.team, [])
  assert.equal(db.sessions.length, 1)
  const [s] = db.sessions
  assert.ok(isUntouched(s))
  assert.deepEqual(s.team, [])
  assert.equal(s.context.brief, '')
  const pool = availableModels(s, db.library)
  assert.equal(pool.team.length, 0)
  assert.ok(pool.setup.length > 0 && pool.setup.every((item) => item.status === 'configure'))
  assert.deepEqual(candidates(pool, 'gpt'), [])
  assert.deepEqual((await openWorkspace()).db.library.team, [])
})

test('history and earlier sign-ins cannot register profiles for a new owner', () => {
  const s = freshSession()
  addMember(s, { handle: 'GPT', family: 'GPT' }, role('Engineer'))
  add(s, 'GPT', 'Archived response')
  const db = { sessions: [s] }
  prepareWorkspace(db)
  assert.deepEqual(db.library.team, [])
  assert.deepEqual(s.team, [])
  assert.equal(s.messages[0].text, 'Archived response')
  assert.deepEqual(availableModels(s, db.library).team, [])
})
test('blank sessions stay out of history until there is something to return to', () => {
  const s = freshSession()
  assert.equal(isUntouched(s), true)
  for (const update of [
    { input: 'A prompt' },
    { workingDraft: '' },
    { context: { ...s.context, brief: 'A plan' } },
    { title: 'Trip' },
    { mode: 'Parallel' },
  ]) {
    assert.equal(isUntouched({ ...s, ...update }), false)
  }
})
test('welcome uses a first name when available and skips placeholders', () => {
  assert.equal(greeting('Ada Okafor', 8), 'Good morning, Ada')
  assert.equal(greeting('Renée Smith', 12), 'Good afternoon, Renée')
  assert.equal(greeting('李', 19), 'Good evening, 李')
  for (const label of ['My workspace', 'Local workspace', '', 'a@b.test'])
    assert.equal(greeting(label, 13), 'What’s on your mind?')
})

test('a missing team field never creates a default pair', () => {
  const s = freshSession()
  delete s.team
  prepareWorkspace({ sessions: [s] })
  assert.deepEqual(s.team, [])
  assert.equal(s.lead, '')
})
