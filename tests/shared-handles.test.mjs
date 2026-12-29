import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { addMember } from '../src/models.ts'

// The handles the client refuses in addMember (src/models.ts:63).
const reserved = ['you', 'all', 'assistant', 'user', 'bot', 'me', 'model', 'ai', 'human']
const capitalised = (name) => name[0].toUpperCase() + name.slice(1)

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
async function setup(models = [{ family: 'GPT', handle: 'GPT' }]) {
  const db = await memoryDatabase()
  const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
  const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Launch plan', team: models },
    messages: [],
    versions: [],
  })
  assert.equal(saved.status, 200)
  const invite = await call(ada, 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
  const joined = await call(bea, 'POST', 'join', { token: (await invite.json()).token, name: 'Bea' })
  assert.equal(joined.status, 200)
  const team = async () => (await (await call(ada, 'GET', 'shared/ada/s1')).json()).metadata.team
  return { bea, team }
}
const draft = (env, body) => call(env, 'POST', 'shared/ada/s1/draft', body)

test('a guest cannot save a team model under a reserved name, in any case', async () => {
  const { bea, team } = await setup()
  const before = await team()
  for (const name of reserved.flatMap((n) => [n, capitalised(n)])) {
    const sent = await draft(bea, { team: [{ family: 'GPT', handle: name }] })
    assert.equal(sent.status, 400, name)
    assert.deepEqual(await sent.json(), { error: 'Unsupported draft.' })
  }
  assert.deepEqual(await team(), before)
})

test('the client refuses the same reserved names', () => {
  for (const name of reserved.flatMap((n) => [n, capitalised(n)]))
    assert.throws(
      () => addMember({ team: [], roles: {} }, { family: 'GPT', handle: name }, {}),
      /short name/,
      name,
    )
})

test('a normal handle still saves', async () => {
  const { bea, team } = await setup()
  const sent = await draft(bea, { team: [{ family: 'Claude', handle: 'Claude' }] })
  assert.equal(sent.status, 200)
  assert.deepEqual(
    (await team()).map((m) => m.handle),
    ['Claude'],
  )
})

// A team saved before this check (only possible by a hand-made request) keeps working for
// everything except a guest's model change, which answers 400 until the owner renames the model.
test('a stored team that already holds a reserved name is left alone', async () => {
  const { bea, team } = await setup([{ family: 'GPT', handle: 'Human' }])
  assert.equal((await draft(bea, { workingDraft: 'Still saves' })).status, 200)
  const kept = [
    { family: 'GPT', handle: 'Human' },
    { family: 'Claude', handle: 'Claude' },
  ]
  assert.equal((await draft(bea, { team: kept })).status, 400)
  assert.deepEqual(
    (await team()).map((m) => m.handle),
    ['Human'],
  )
})

// The built-in object property names (src/models.ts:64), plus near misses, must get the same
// answer from the client and the server (#110).
test('the server and the client refuse the same built-in property names', async () => {
  const { bea, team } = await setup()
  const before = await team()
  const names = [...Object.getOwnPropertyNames(Object.prototype), 'prototype', 'ToString', 'Scout']
  const refused = { client: [], server: [] }
  for (const name of names) {
    try {
      addMember({ team: [], roles: {} }, { family: 'GPT', handle: name }, {})
    } catch {
      refused.client.push(name)
    }
    const sent = await draft(bea, { team: [{ family: 'GPT', handle: name }] })
    if (sent.status === 400) refused.server.push(name)
    else assert.equal(sent.status, 200, name)
  }
  assert.deepEqual(refused.server, refused.client)
  for (const name of ['toString', 'constructor', 'hasOwnProperty', 'valueOf'])
    assert.ok(refused.server.includes(name), name)
  assert.ok(!refused.server.includes('Scout'))
  assert.notDeepEqual(await team(), before)
})
