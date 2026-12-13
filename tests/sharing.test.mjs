import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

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
async function setup() {
  const db = await memoryDatabase()
  const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
  const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
  const cal = { db, owner: 'cal', display: 'Cal', secret: '' }
  const turn = (id, author = 'You', text = id) => ({ id, author, text, time: 1 })
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Launch plan', team: [] },
    messages: [turn('t1')],
    versions: [{ number: 1, tag: 'Draft', time: 1, text: 'v1' }],
  })
  assert.equal(saved.status, 200)
  return { db, ada, bea, cal, turn, revision: (await saved.json()).revision }
}
async function share(env, session = 's1') {
  const response = await call(env, 'POST', 'sessions/' + session + '/invite', { name: 'Ada Lovelace' })
  return response.status === 200 ? (await response.json()).token : null
}

test('an invite link lets another account read the session and see who is in it', async () => {
  const { ada, bea, cal } = await setup()
  const token = await share(ada)
  assert.equal(await share(ada), token)
  assert.equal(await share(ada, 'missing'), null)
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  const joined = await call(bea, 'POST', 'join', { token, name: 'Bea Smith' })
  assert.deepEqual(await joined.json(), { owner: 'ada', session: 's1', name: 'Ada Lovelace' })
  const view = await (await call(bea, 'GET', 'shared/ada/s1')).json()
  assert.equal(view.metadata.title, 'Launch plan')
  assert.deepEqual(
    view.messages.map((m) => m.id),
    ['t1'],
  )
  assert.deepEqual(view.versions[0].text, 'v1')
  assert.deepEqual(view.members, ['Bea Smith'])
  assert.equal((await call(cal, 'GET', 'shared/ada/s1')).status, 404)
  const workspace = await (await call(bea, 'GET', 'workspace')).json()
  assert.equal(workspace.user, 'bea')
  assert.deepEqual(workspace.memberships, [{ owner: 'ada', session: 's1', name: 'Ada Lovelace' }])
  assert.equal((await call(bea, 'POST', 'join', { token: 'x'.repeat(24) })).status, 404)
})

test('members append turns under their own name without disturbing the owner’s writes', async () => {
  const { ada, bea, cal, turn, revision } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  const forged = { ...turn('t2'), by: 'Ada', byId: 'ada' }
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: [forged, turn('t3', 'GPT')],
  })
  assert.equal(sent.status, 200)
  await call(bea, 'POST', 'shared/ada/s1/turns', { name: 'Bea', messages: [turn('t2', 'You', 'again')] })
  assert.equal((await call(cal, 'POST', 'shared/ada/s1/turns', { messages: [turn('t9')] })).status, 404)
  const malformed = { ...turn('t8'), time: '22:31' }
  assert.equal((await call(bea, 'POST', 'shared/ada/s1/turns', { messages: [malformed] })).status, 400)
  const later = await (await call(ada, 'GET', 'shared/ada/s1?after=1')).json()
  assert.equal(later.total, 3)
  assert.deepEqual(
    later.messages.map((m) => [m.id, m.text, m.by, m.byId]),
    [
      ['t2', 't2', 'Bea', 'bea'],
      ['t3', 't3', undefined, undefined],
    ],
  )
  // The owner's next save still matches its revision and resending merged turns is harmless.
  const owner = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { title: 'Launch plan v2', team: [] },
    messages: [turn('t2'), turn('t4')],
    versions: [],
  })
  assert.equal(owner.status, 200)
  const all = await (await call(bea, 'GET', 'shared/ada/s1')).json()
  assert.deepEqual(
    all.messages.map((m) => m.id),
    ['t1', 't2', 't3', 't4'],
  )
  assert.equal(all.metadata.title, 'Launch plan v2')
})

test('stopping, leaving or deleting ends access', async () => {
  const { ada, bea, revision } = await setup()
  let token = await share(ada)
  await call(bea, 'POST', 'join', { token })
  await call(bea, 'DELETE', 'shared/ada/s1/member')
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  await call(bea, 'POST', 'join', { token })
  await call(ada, 'DELETE', 'sessions/s1/invite')
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  assert.equal((await call(bea, 'POST', 'join', { token })).status, 404)
  token = await share(ada)
  await call(bea, 'POST', 'join', { token })
  await call(ada, 'PUT', 'records/s1', { revision, metadata: null, messages: [], versions: [] })
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  assert.deepEqual((await (await call(bea, 'GET', 'workspace')).json()).memberships, [])
})
