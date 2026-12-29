import assert from 'node:assert/strict'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { api } from '../server/api.ts'
import { maxTries } from '../server/locks.ts'
import { memoryDatabase } from '../server/memory.ts'

const call = (env, method, path, body, key) =>
  api.request(
    '/api/' + path,
    {
      method,
      headers: {
        'X-Tandem': '1',
        'Content-Type': 'application/json',
        ...(key && { 'X-Tandem-Lock': key }),
      },
      body: body && JSON.stringify(body),
    },
    env,
  )
const session = (title, revision = '') => ({
  revision,
  metadata: { title },
  messages: revision ? [] : [{ id: title + '-m', author: 'You', text: title + ' text', time: 1 }],
  versions: revision ? [] : [{ number: 1, tag: 'Manual edit', time: 1, text: title + ' draft' }],
})
async function setup() {
  const db = await memoryDatabase()
  const ada = {
    db,
    owner: 'ada',
    display: 'Ada',
    secret: '',
    ownsAccount: async (_, __, p) => p === 'right',
  }
  const { revision } = await (await call(ada, 'PUT', 'records/s1', session('SECRET'))).json()
  await call(ada, 'PUT', 'records/s2', session('Open'))
  return { db, ada, revision }
}
const pin = async (env, value = '1234') => (await call(env, 'POST', 'lock/pin', { pin: value })).json()

test('a locked session leaves the server only after the right PIN', async () => {
  const { ada, revision } = await setup()
  assert.equal((await call(ada, 'PUT', 'lock/sessions/s1')).status, 409, 'needs a PIN first')
  const { key } = await pin(ada)
  assert.equal((await call(ada, 'PUT', 'lock/sessions/s1')).status, 200)
  const text = await (await call(ada, 'GET', 'workspace')).text()
  assert.doesNotMatch(text, /SECRET/)
  assert.deepEqual(JSON.parse(text).locked, { pin: true, count: 1 })
  assert.deepEqual(
    JSON.parse(text).records.map((r) => r.id),
    ['s2'],
  )
  // No other route reads it, changes it, or clears the lock by saving over it.
  for (const [method, path, body] of [
    ['GET', 'shared/ada/s1'],
    ['POST', 'shared/ada/s1/draft', {}],
    ['PUT', 'records/s1', session('New', revision)],
    ['DELETE', 'lock/sessions/s1'],
  ])
    for (const wrong of [undefined, 'x', key.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))])
      assert.equal((await call(ada, method, path, body, wrong)).status, 423, method + ' ' + path)
  const wrong = await call(ada, 'POST', 'lock/open', { pin: '9999' })
  assert.equal(wrong.status, 403)
  assert.doesNotMatch(await wrong.text(), /SECRET/)
  const opened = await (await call(ada, 'POST', 'lock/open', { pin: '1234' })).json()
  assert.deepEqual(
    opened.records.map((r) => r.messages[0].text),
    ['SECRET text'],
  )
  assert.equal(opened.records[0].versions[0].text, 'SECRET draft')
  // With the key it saves as usual, and stays locked.
  assert.equal(
    (await call(ada, 'PUT', 'records/s1', session('SECRET 2', revision), opened.key)).status,
    200,
  )
  assert.doesNotMatch(await (await call(ada, 'GET', 'workspace')).text(), /SECRET/)
  assert.equal((await call(ada, 'DELETE', 'lock/sessions/s1', undefined, opened.key)).status, 200)
  assert.match(await (await call(ada, 'GET', 'workspace')).text(), /SECRET 2/)
})
test('five wrong PINs hold the right one back for 15 minutes', async () => {
  const { db, ada } = await setup()
  await pin(ada)
  const tries = await Promise.all(
    Array.from({ length: maxTries + 5 }, () => call(ada, 'POST', 'lock/open', { pin: '0000' })),
  )
  assert.equal(tries.filter((r) => r.status === 403).length, maxTries - 1)
  const held = await call(ada, 'POST', 'lock/open', { pin: '1234' })
  assert.equal(held.status, 429)
  assert.match((await held.json()).error, /15 minutes/)
  await db.atomic([sql`update tandem.locks set until=1`])
  // The wait gives five new tries, not one.
  assert.match(
    (await (await call(ada, 'POST', 'lock/open', { pin: '0000' })).json()).error,
    /4 tries left/,
  )
  assert.equal((await call(ada, 'POST', 'lock/open', { pin: '1234' })).status, 200)
  const [[row]] = await db.atomic([sql`select tries,until,hash from tandem.locks`])
  assert.deepEqual([Number(row.tries), Number(row.until)], [0, 0])
  assert.doesNotMatch(row.hash, /1234/)
})
test('a PIN is replaced only with the key or the account password, and old keys stop working', async () => {
  const { ada } = await setup()
  const { key } = await pin(ada)
  await call(ada, 'PUT', 'lock/sessions/s1')
  assert.equal((await call(ada, 'POST', 'lock/pin', { pin: '5678' })).status, 409)
  const attempt = (password) => call(ada, 'POST', 'lock/pin', { pin: '5678', email: 'a@b.c', password })
  assert.equal((await attempt('wrong')).status, 403)
  assert.equal((await call(ada, 'POST', 'lock/open', { pin: '1234' })).status, 200)
  assert.equal((await attempt('right')).status, 200)
  assert.equal((await call(ada, 'DELETE', 'lock/sessions/s1', undefined, key)).status, 423)
  assert.equal((await call(ada, 'POST', 'lock/open', { pin: '1234' })).status, 403)
  const opened = await (await call(ada, 'POST', 'lock/open', { pin: '5678' })).json()
  assert.equal(opened.records.length, 1, 'nothing is lost with a forgotten PIN')
  for (const bad of ['123', '12345', 'abcd', 1234])
    assert.equal((await call(ada, 'POST', 'lock/pin', { pin: bad })).status, 400)
})
test('a shared or public session cannot be locked, and a locked one cannot be shared', async () => {
  const { ada } = await setup()
  await pin(ada)
  for (const [path, body] of [
    ['invite', { name: 'Ada' }],
    ['public', { name: 'Ada' }],
    ['document', { name: 'Ada' }],
  ]) {
    assert.equal((await call(ada, 'POST', 'sessions/s1/' + path, body)).status, 200)
    assert.equal((await call(ada, 'PUT', 'lock/sessions/s1')).status, 409, path)
    await call(ada, 'DELETE', 'sessions/s1/' + path)
  }
  assert.equal((await call(ada, 'PUT', 'lock/sessions/s1')).status, 200)
  for (const path of ['invite', 'public', 'document'])
    assert.equal((await call(ada, 'POST', 'sessions/s1/' + path, { name: 'Ada' })).status, 409)
})
test('a PIN and key open only their own person’s sessions', async () => {
  const { db, ada } = await setup()
  const { key } = await pin(ada)
  await call(ada, 'PUT', 'lock/sessions/s1')
  const bea = { ...ada, db, owner: 'bea' }
  await pin(bea, '1111')
  const { records } = await (await call(bea, 'POST', 'lock/open', { pin: '1111' })).json()
  assert.deepEqual(records, [])
  assert.equal((await call(bea, 'DELETE', 'lock/sessions/s1', undefined, key)).status, 423)
  assert.equal((await call(bea, 'PUT', 'lock/sessions/s2')).status, 409)
})
