import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { openWorkspace } from '../src/storage.ts'
import { festival, greeting, isStarting, isUntouched, openingSession } from '../src/session.ts'
import { freshSession, add, role } from '../src/workspace.js'
import { addMember, candidates, memberNames } from '../src/models.ts'
import { modelList } from '../server/bedrock.ts'
import { availableModels, prepareWorkspace } from '../src/library.js'

function freshLogin(t, models) {
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path === '/api/workspace') return Response.json({ display: 'Jordan Chen', records: [] })
    assert.equal(path, '/api/models')
    assert.equal(sentBody(init).accountId, 'tandem')
    return models ? Response.json({ data: models }) : Response.json({ error: 'Down' }, { status: 502 })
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
}

// Runs first: the model catalogue is kept in memory for the rest of the file.
test('starter models are not seeded while the included models are unreachable', async (t) => {
  freshLogin(t)
  const { db } = await openWorkspace()
  assert.deepEqual(db.library.team, [])
  assert.ok(!db.library.seeded)
  const pool = availableModels(db.sessions[0], db.library)
  assert.ok(pool.setup.length > 0 && pool.setup.every((item) => item.status === 'configure'))
})

test('a fresh login starts with included models ready but nothing selected', async (t) => {
  freshLogin(t, modelList())
  const { db } = await openWorkspace()
  assert.deepEqual(db.accounts, [{ id: 'tandem', name: 'Tandem' }])
  assert.deepEqual(memberNames(db.library), ['GPT', 'DeepSeek', 'Mistral'])
  assert.ok(db.library.seeded)
  assert.deepEqual(db.library.roles.GPT, { name: '', task: '' })
  assert.equal(db.sessions.length, 1)
  const [s] = db.sessions
  assert.ok(isUntouched(s))
  assert.deepEqual(s.team, [])
  assert.equal(s.context.brief, '')
  const pool = availableModels(s, db.library)
  assert.deepEqual(memberNames(pool), ['GPT', 'DeepSeek', 'Mistral'])
  assert.deepEqual(
    candidates(pool, 'gpt').map((c) => c.handle),
    ['GPT'],
  )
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
  assert.equal(greeting('Ada Okafor', 2), 'Good evening, Ada')
  for (const label of ['My workspace', 'Local workspace', '', 'a@b.test'])
    assert.equal(greeting(label, 13), 'Good afternoon')
})
test('festivals have a greeting of their own, on their days only', () => {
  const on = (day) => festival(new Date(day + 'T12:00'))
  assert.equal(on('2031-01-02'), 'Happy New Year')
  assert.equal(on('2027-01-08'), '')
  assert.equal(on('2027-03-28'), 'Happy Easter')
  // Two at once: the first listed, then the other for the rest of its days.
  assert.deepEqual(['2027-12-25', '2027-12-28', '2028-01-01'].map(on), ['Merry Christmas', 'Happy Hanukkah', 'Happy New Year'])
  assert.equal(greeting('Ada Okafor', 8, 0, 'Happy New Year'), 'Happy New Year, Ada')
  assert.equal(greeting('Ada Okafor', 8, 1, 'Happy New Year'), greeting('Ada Okafor', 8, 1))
})
test('the greeting changes from one session to the next, with or without a name', () => {
  for (const name of ['Mustapha Okafor', ''])
    for (const hour of [2, 9, 13, 19, 23])
      for (let turn = 0; turn < 20; turn++) {
        const line = greeting(name, hour, turn)
        assert.notEqual(line, greeting(name, hour, turn + 1))
        assert.doesNotMatch(line, /undefined|, [?]|,$/)
        assert.ok(line.length <= 30, line)
      }
})

test('a missing team field never creates a default pair', () => {
  const s = freshSession()
  delete s.team
  prepareWorkspace({ sessions: [s] })
  assert.deepEqual(s.team, [])
  assert.equal(s.lead, '')
})

test('a reload returns to the open session, or to a new one when it was never saved', () => {
  const old = { ...freshSession(), id: 'old', title: 'Old', messages: [{ author: 'You', text: 'Hi' }] }
  const sessions = [old]
  assert.equal(openingSession(sessions, 'old'), old)
  const opened = openingSession(sessions, 'never-saved', { mode: 'Co-create', format: 'Product brief' })
  assert.ok(isUntouched(opened))
  assert.ok(sessions.includes(opened))
  assert.equal(openingSession(sessions, null), opened, 'an untouched session is reused')
})

test('a session counts as new until something is sent or written', () => {
  const s = freshSession()
  assert.ok(isStarting({ ...s, input: 'typing' }))
  assert.ok(!isStarting({ ...s, messages: [{}] }))
  assert.ok(!isStarting({ ...s, workingDraft: '' }))
  assert.ok(!isStarting({ ...s, title: 'Named' }))
})
