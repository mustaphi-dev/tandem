import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { applyShared, createWriter, openWorkspace } from '../src/storage.ts'
import { Store } from '../src/store.ts'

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
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const turn = (id) => ({ id, author: 'You', text: id, time: 1 })
const version = (number, text, time = number) => ({
  number,
  text,
  tag: 'Manual edit',
  time,
  at: 1,
  context: '{}',
})
const texts = (list) => list.map((v) => v.number + ' ' + v.text)
async function setup() {
  const db = await memoryDatabase()
  const as = (owner) => ({ db, owner, display: owner, secret: '' })
  const [ada, bea] = [as('ada'), as('bea')]
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Trip', context: {} },
    messages: [turn('t1')],
    versions: [version(1, 'first')],
  })
  const { token } = await (
    await call(ada, 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
  ).json()
  await call(bea, 'POST', 'join', { token, name: 'Bea' })
  const read = async () => (await call(ada, 'GET', 'shared/ada/s1')).json()
  return { db, ada, bea, read, revision: (await saved.json()).revision }
}
const draft = (env, versions) => call(env, 'POST', 'shared/ada/s1/draft', { versions })
const save = (env, revision, versions, messages = []) =>
  call(env, 'PUT', 'records/s1', { revision, metadata: { title: 'Trip' }, messages, versions })

test('the owner and a guest who pick the same number both keep their version (ADR-0052)', async () => {
  const { ada, bea, read, revision } = await setup()
  assert.equal((await draft(bea, [version(2, 'bea')])).status, 200)
  const saved = await save(ada, revision, [version(2, 'ada', 5)], [turn('t2')])
  assert.equal(saved.status, 200)
  assert.deepEqual((await saved.json()).versions, [3])
  const { versions, messages } = await read()
  assert.deepEqual(texts(versions), ['1 first', '2 bea', '3 ada'])
  assert.ok(messages.some((m) => m.id === 't2'))
  // The other way round: a guest is not told "saved" while their text is dropped.
  const late = await draft(bea, [version(3, 'bea again', 6)])
  assert.deepEqual((await late.json()).versions, [4])
  assert.deepEqual(texts((await read()).versions).at(-1), '4 bea again')
  // Sent again after a lost answer, a version is not saved twice.
  assert.deepEqual((await (await draft(bea, [version(3, 'bea again', 6)])).json()).versions, [4])
  assert.equal((await read()).versions.length, 4)
})

test('a version sent again after a file in it was deleted does not bring the old text back', async () => {
  const { ada, bea, read, revision } = await setup()
  const image = 'a'.repeat(16)
  const old = version(2, 'Plan ![me](images/' + image + ')', 8)
  await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { title: 'Trip', images: { [image]: '' } },
    uploads: { [image]: png },
    messages: [],
    versions: [old],
  })
  assert.equal((await call(ada, 'DELETE', 'shared/ada/s1/files/' + image)).status, 200)
  // A guest's tab that has not checked since still holds the old copy.
  assert.deepEqual((await (await draft(bea, [old])).json()).versions, [2])
  assert.deepEqual(texts((await read()).versions), ['1 first', '2 Plan '])
})

test('a very high version number cannot stop later saves', async () => {
  const { db, ada, bea, read, revision } = await setup()
  assert.equal((await draft(bea, [version(2147483647, 'high')])).status, 200)
  const saved = await save(ada, revision, [version(3, 'next', 9)])
  assert.equal(saved.status, 200)
  assert.deepEqual(texts((await read()).versions), ['1 first', '2 high', '3 next'])
  // One saved before the server chose the numbers can be deleted, and is ignored until then.
  await db.atomic([
    sql`insert into tandem.versions(owner,session,number,tag,created,body) values ('ada','s1',2147483647,'x',1,${JSON.stringify(version(2147483647, 'old'))})`,
  ])
  const next = await save(ada, (await saved.json()).revision, [version(2147483648, 'after', 10)])
  assert.deepEqual((await next.json()).versions, [4])
  assert.equal((await call(ada, 'DELETE', 'sessions/s1/versions/2147483647')).status, 200)
})

test('the app takes over the numbers and never sends or shows a version twice', async (t) => {
  const { ada, bea, read, revision } = await setup()
  await draft(bea, [version(2, 'bea')])
  const s = {
    id: 's1',
    title: 'Trip',
    shared: true,
    context: {},
    messages: [turn('t1')],
    versions: [version(1, 'first'), version(2, 'ada', 5)],
  }
  const errors = []
  const writer = createWriter(
    [{ id: 's1', revision, metadata: {}, messages: [turn('t1')], versions: [version(1, 'first')] }],
    (message) => message && errors.push(message),
  )
  let during = () => s.versions.push(version(3, 'made meanwhile', 7))
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    const response = await api.request(path, init, ada)
    during?.()
    during = undefined
    return response
  })
  writer.session(s)
  await writer.flush()
  assert.deepEqual(texts(s.versions), ['1 first', '3 ada', '4 made meanwhile'])
  applyShared(s, await read())
  assert.deepEqual(texts(s.versions), ['1 first', '2 bea', '3 ada', '4 made meanwhile'])
  writer.session(s)
  await writer.flush()
  assert.deepEqual(errors, [])
  assert.deepEqual(texts((await read()).versions), texts(s.versions))
})

test('a guest’s message sent while a save is running still goes out', async (t) => {
  const { bea, read } = await setup()
  const s = {
    id: 's1',
    guest: { owner: 'ada', name: 'Ada', role: 'edit' },
    context: { brief: '', audience: '', constraints: '', format: '' },
    messages: [turn('t1'), turn('g1')],
    versions: [version(1, 'first')],
  }
  const writer = createWriter(
    [{ id: 's1', revision: '', metadata: {}, messages: [turn('t1')], versions: s.versions }],
    () => {},
  )
  writer.name('Bea')
  let during = () => s.messages.push(turn('g2'))
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    const response = await api.request(path, init, bea)
    if (path.endsWith('/turns')) {
      during?.()
      during = undefined
    }
    return response
  })
  writer.session(s)
  await writer.flush()
  writer.session(s)
  await writer.flush()
  assert.deepEqual(
    (await read()).messages.map((m) => m.id),
    ['t1', 'g1', 'g2'],
  )
})

test('a check counts only the messages it returns, so the next one starts at the right place', async () => {
  const { db, bea } = await setup()
  // A message that lands between the reads of one check.
  const atomic = (queries) =>
    db.atomic(queries).then(async (rows) => {
      if (queries.length > 3) rows.at(-1)[0] = { ...rows.at(-1)[0], total: 2 }
      return rows
    })
  const data = await (await call({ ...bea, db: { ...db, atomic } }, 'GET', 'shared/ada/s1')).json()
  assert.equal(data.total, data.messages.length)
  const later = await (await call(bea, 'GET', 'shared/ada/s1?after=1')).json()
  assert.deepEqual([later.messages.length, later.total], [0, 1])
})

test('saves go on after a number just under the limit, and never reuse a deleted one', async () => {
  const { db, ada, read, revision } = await setup()
  await db.atomic([
    sql`insert into tandem.versions(owner,session,number,tag,created,body) values ('ada','s1',999999,'x',1,${JSON.stringify(version(999999, 'old'))})`,
  ])
  let now = revision
  const numbers = []
  const next = async (text, time, metadata) => {
    const body = { revision: now, metadata: { title: 'Trip', ...metadata }, messages: [], versions: [version(2, text, time)] }
    const response = await call(ada, 'PUT', 'records/s1', body)
    assert.equal(response.status, 200)
    const saved = await response.json()
    now = saved.revision
    numbers.push(...saved.versions)
  }
  await next('a', 11)
  await next('b', 12)
  const removed = await call(ada, 'DELETE', 'sessions/s1/versions/1000001')
  now = (await removed.json()).revision
  await next('c', 13, { dropped: [1000001] })
  assert.deepEqual(numbers, [1000000, 1000001, 1000002])
  assert.deepEqual(texts((await read()).versions).slice(2), ['1000000 a', '1000002 c'])
})

test('a version is shown once when a check brings it back before the retry', async (t) => {
  const { ada, bea, read } = await setup()
  await draft(ada, [version(2, 'ada', 70)])
  const s = {
    id: 's1',
    guest: { owner: 'ada', name: 'Ada', role: 'edit' },
    context: { brief: '', audience: '', constraints: '', format: '' },
    messages: [turn('t1')],
    versions: [version(1, 'first'), version(2, 'bea', 80)],
  }
  const saved = { id: 's1', revision: '', metadata: {}, messages: [turn('t1')], versions: [version(1, 'first')] }
  const writer = createWriter([saved], () => {})
  let lost = false
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    const response = await api.request(path, init, bea)
    if (lost) return response
    lost = true
    throw new Error('The answer was lost')
  })
  writer.session(s)
  await writer.flush()
  applyShared(s, await read(), { pending: writer.pending() })
  await writer.flush()
  applyShared(s, await read(), { pending: writer.pending() })
  assert.deepEqual(texts(s.versions), ['1 first', '2 ada', '3 bea'])
  assert.deepEqual(texts((await read()).versions), texts(s.versions))
})

test('saving a message locks the session, so messages appear in order', async () => {
  const { db, bea } = await setup()
  // Postgres notes the transaction that locked a row in its xmax. An update clears it.
  await db.atomic([sql`update tandem.sessions set updated=updated`])
  const locked = async () => (await db.atomic([sql`select xmax::text from tandem.sessions`]))[0][0].xmax
  assert.equal(await locked(), '0')
  await call(bea, 'POST', 'shared/ada/s1/turns', { name: 'Bea', messages: [turn('g1')] })
  assert.notEqual(await locked(), '0')
})

// An open workspace. Its synthesis waits until `write` is called.
async function writing(t, who) {
  const x = await setup()
  const agent = { handle: 'GPT', family: 'GPT', accountId: 'tandem' }
  await call(x.ada, 'PUT', 'records/s1', {
    revision: x.revision,
    metadata: {
      title: 'Trip',
      shared: true,
      mode: 'Co-create',
      input: '',
      team: [agent],
      roles: {},
      lead: 'GPT',
      target: 'all',
      context: { brief: 'b', audience: '', constraints: '', format: 'Summary' },
    },
    messages: [],
    versions: [],
  })
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, hidden: false, getElementById: () => null },
    sessionStorage: { getItem: () => 's1', setItem() {} },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  let write
  const held = new Promise((resolve) => (write = resolve))
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path !== '/api/synthesis') return api.request(path, init, x[who])
    await held
    const chunk = { choices: [{ delta: { content: 'first\n\nMINE' } }] }
    return new Response('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n')
  })
  const store = new Store(await openWorkspace())
  t.after(() => clearTimeout(store.timer))
  store.db.active = 's1'
  store.choose(['GPT'])
  await store.writer.flush()
  store.synthesize(store.session.team[0])
  await new Promise((resolve) => setTimeout(resolve, 20))
  const accept = async () => {
    write()
    for (let i = 0; i < 200 && !store.session.proposal; i++) await new Promise((r) => setTimeout(r, 10))
    await store.writer.flush()
    store.decideAll(true)
    await store.writer.flush()
    assert.equal(store.error || '', '')
    return texts((await x.read()).versions)
  }
  return { ...x, store, accept }
}

for (const [who, other] of [
  ['ada', 'bea'],
  ['bea', 'ada'],
])
  test(`${who}’s accepted synthesis is saved when ${other} saved a version while it was written`, async (t) => {
    const x = await writing(t, who)
    await draft(x[other], [version(2, 'theirs', 77)])
    await x.store.poll()
    assert.deepEqual((await x.accept()).slice(0, 2), ['1 first', '2 theirs'])
    assert.match(texts((await x.read()).versions)[2], /^3 [^]*MINE/)
  })

test('a guest’s accepted synthesis is saved when its first number was deleted meanwhile', async (t) => {
  const x = await writing(t, 'bea')
  await draft(x.ada, [version(2, 'by mistake', 77)])
  await x.store.poll()
  assert.equal((await call(x.ada, 'DELETE', 'sessions/s1/versions/2')).status, 200)
  await x.store.poll()
  assert.match((await x.accept())[1], /^3 [^]*MINE/)
})
