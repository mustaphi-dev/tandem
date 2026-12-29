import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { applyShared, createWriter } from '../src/storage.ts'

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
  const { sql } = await import('drizzle-orm')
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
