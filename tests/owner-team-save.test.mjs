import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { createWriter } from '../src/storage.ts'

// ADR-0013: the owner's routine save must not undo a guest's model change.
const call = (env, method, path, body) =>
  api.request(
    '/api/' + path,
    {
      method,
      headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    },
    env,
  )
const turn = (id, author = 'You') => ({ id, author, text: id, time: 1 })
const gpt = { family: 'GPT', handle: 'GPT' }
const kimi = { family: 'Kimi', handle: 'Kimi', accountId: 'tandem' }
async function setup() {
  const db = await memoryDatabase()
  const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
  const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Launch plan', shared: true, team: [gpt], roles: {}, lead: 'GPT', target: 'all' },
    messages: [turn('t1')],
    versions: [],
  })
  const invite = await call(ada, 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
  await call(bea, 'POST', 'join', { token: (await invite.json()).token, name: 'Bea' })
  return { ada, bea, revision: (await saved.json()).revision }
}
const stored = async (env) => (await (await call(env, 'GET', 'shared/ada/s1')).json()).metadata
const handles = (metadata) => metadata.team.map((agent) => agent.handle)

test('the owner’s routine save keeps the model a guest just added, and its reply is stored', async () => {
  const { ada, bea, revision } = await setup()
  const draft = await call(bea, 'POST', 'shared/ada/s1/draft', { team: [gpt, kimi], roles: {}, lead: 'GPT' })
  assert.equal(draft.status, 200)
  // The owner types before their poll has seen Kimi. Their save carries no model fields.
  const put = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { title: 'Launch plan', shared: true, input: 'typing' },
    messages: [],
    versions: [],
  })
  assert.equal(put.status, 200)
  const metadata = await stored(ada)
  assert.deepEqual(handles(metadata), ['GPT', 'Kimi'])
  assert.equal(metadata.lead, 'GPT')
  assert.equal(metadata.target, 'all')
  assert.equal(metadata.input, 'typing')
  const reply = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: [turn('ask'), turn('answer', 'Kimi')],
  })
  assert.deepEqual(await reply.json(), { saved: true, skipped: 0 })
})

test('an owner save that carries a team replaces the stored one, removals included', async () => {
  const { ada, bea, revision } = await setup()
  await call(bea, 'POST', 'shared/ada/s1/draft', { team: [gpt, kimi], roles: {}, lead: 'Kimi' })
  const put = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { title: 'Launch plan', shared: true, team: [gpt], roles: {}, lead: 'GPT', target: 'all' },
    messages: [],
    versions: [],
  })
  assert.equal(put.status, 200)
  const metadata = await stored(ada)
  assert.deepEqual(handles(metadata), ['GPT'])
  assert.equal(metadata.lead, 'GPT')
})

test('a stale owner save without a team still gets the revision conflict', async () => {
  const { ada, revision } = await setup()
  const body = { revision, metadata: { title: 'One', shared: true }, messages: [], versions: [] }
  assert.equal((await call(ada, 'PUT', 'records/s1', body)).status, 200)
  assert.equal((await call(ada, 'PUT', 'records/s1', { ...body, metadata: { title: 'Two' } })).status, 409)
  assert.equal((await stored(ada)).title, 'One')
})

// Postgres JSON functions refuse \u0000 and lone surrogate escapes, which JSON.stringify writes.
// One such string stored in a record must not make every later save of it fail.
const refused = { nul: 'a\u0000b', high: 'ab\ud83d', low: 'ab\ude00' }
for (const [name, text] of Object.entries(refused)) {
  test(`the owner’s next save still works after the owner saved text Postgres refuses (${name})`, async () => {
    const { ada, revision } = await setup()
    const put = await call(ada, 'PUT', 'records/s1', {
      revision,
      metadata: { title: 'Launch plan', shared: true, input: text },
      messages: [],
      versions: [],
    })
    assert.equal(put.status, 200)
    // The next save reads that stored text back to keep the team.
    const again = await call(ada, 'PUT', 'records/s1', {
      revision: (await put.json()).revision,
      metadata: { title: 'Launch plan', shared: true, input: text + 'c' },
      messages: [turn('m1')],
      versions: [],
    })
    assert.equal(again.status, 200)
    const metadata = await stored(ada)
    assert.deepEqual(handles(metadata), ['GPT'])
    assert.equal(metadata.input, text + 'c')
  })

  test(`the owner’s save still works after a guest’s draft holds text Postgres refuses (${name})`, async () => {
    const { ada, bea, revision } = await setup()
    const draft = await call(bea, 'POST', 'shared/ada/s1/draft', { workingDraft: 'hi ' + text })
    assert.equal(draft.status, 200)
    const put = await call(ada, 'PUT', 'records/s1', {
      revision,
      metadata: { title: 'Launch plan', shared: true, input: 'typing' },
      messages: [turn('m1')],
      versions: [],
    })
    assert.equal(put.status, 200)
    const view = await (await call(ada, 'GET', 'shared/ada/s1')).json()
    assert.deepEqual(handles(view.metadata), ['GPT'])
    assert.deepEqual(
      view.messages.map((m) => m.id),
      ['t1', 'm1'],
    )
  })

  test(`settings can be saved again after holding text Postgres refuses (${name})`, async () => {
    const { ada } = await setup()
    const first = await call(ada, 'PUT', 'records/settings', {
      revision: '',
      metadata: { name: 'Ada ' + text },
      messages: [],
      versions: [],
    })
    assert.equal(first.status, 200)
    const second = await call(ada, 'PUT', 'records/settings', {
      revision: (await first.json()).revision,
      metadata: { name: 'Ada ' + text + '!' },
      messages: [],
      versions: [],
    })
    assert.equal(second.status, 200)
  })
}

function ownerWriter(t, env, revision, session) {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path.endsWith('/records/' + session.id)) bodies.push(sentBody(init))
    return api.request(path, init, env)
  })
  const writer = createWriter(
    [{ id: session.id, revision, metadata: {}, messages: session.messages, versions: [] }],
    (message) => assert.equal(message, ''),
  )
  return { writer, bodies }
}
const ownerSession = (shared) => ({
  id: 's1',
  title: 'Launch plan',
  shared,
  input: 'typing',
  messages: [turn('t1')],
  versions: [],
  team: [gpt],
  roles: {},
  lead: 'GPT',
  target: 'all',
})
const modelKeys = (body) => ['team', 'roles', 'lead', 'target'].filter((key) => key in body.metadata)

test('the owner’s writer sends model fields for a shared session only after the owner chose models', async (t) => {
  const { ada, revision } = await setup()
  const session = ownerSession(true)
  const { writer, bodies } = ownerWriter(t, ada, revision, session)
  writer.session(session)
  await writer.flush()
  assert.deepEqual(modelKeys(bodies[0]), [])
  assert.equal(bodies[0].metadata.input, 'typing')
  // The session object itself still holds its team.
  assert.deepEqual(handles(session), ['GPT'])
  session.team = [gpt, kimi]
  writer.modelsChanged(session)
  writer.session(session)
  await writer.flush()
  assert.deepEqual(modelKeys(bodies[1]), ['team', 'roles', 'lead', 'target'])
  assert.deepEqual(handles(await stored(ada)), ['GPT', 'Kimi'])
  // Once that choice is saved, routine saves leave the models out again.
  writer.session(session)
  await writer.flush()
  assert.deepEqual(modelKeys(bodies[2]), [])
})

test('the owner’s writer always sends model fields for an unshared session', async (t) => {
  const { ada, revision } = await setup()
  const session = ownerSession(false)
  const { writer, bodies } = ownerWriter(t, ada, revision, session)
  writer.session(session)
  await writer.flush()
  assert.deepEqual(modelKeys(bodies[0]), ['team', 'roles', 'lead', 'target'])
})

test('a shared session the server has not stored yet is inserted with its models', async (t) => {
  const { ada } = await setup()
  const session = { ...ownerSession(true), id: 's2' }
  const { writer, bodies } = ownerWriter(t, ada, '', session)
  writer.session(session)
  await writer.flush()
  assert.deepEqual(modelKeys(bodies[0]), ['team', 'roles', 'lead', 'target'])
})
