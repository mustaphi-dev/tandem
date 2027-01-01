// A session from another device keeps its models while their account is still loading here (#328).
import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { sentBody } from './sent-body.mjs'

const sse = (text) =>
  new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n')
const until = async (ready) => {
  for (let i = 0; i < 200 && !ready(); i++) await new Promise((r) => setTimeout(r, 5))
}

/** Tab B is open. Then device A connects an account and starts a session with its model. */
async function twoDevices(t, accountId, models = [{ id: 'acme/rocket', name: 'Rocket' }]) {
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, hidden: false, getElementById: () => null },
    sessionStorage: { getItem: () => null, setItem() {} },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  const env = { db: await memoryDatabase(), owner: 'ada', display: 'Ada', secret: '' }
  const list = Promise.withResolvers()
  const asked = []
  let lists = 0
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path === '/api/models' && sentBody(init).accountId === accountId) {
      lists++
      return list.promise.then(() => Response.json({ data: models }))
    }
    if (path === '/api/reply') {
      asked.push(sentBody(init).model)
      return sse('Hello.')
    }
    return api.request(path, init, env)
  })
  const b = new Store(await openWorkspace())
  const a = new Store(await openWorkspace())
  const rocket = { handle: 'Rocket', family: 'Rocket', accountId, modelId: 'acme/rocket', name: 'Rocket' }
  a.db.accounts.push({ id: accountId, name: 'OpenRouter' })
  a.db.library.team.push(rocket)
  a.db.library.roles.Rocket = { name: '', task: '' }
  a.writer.settings(a.db)
  const s = a.session
  Object.assign(s, { title: 'Launch', team: [rocket], roles: { Rocket: { name: '', task: '' } }, lead: 'Rocket' })
  a.writer.session(s)
  await a.writer.flush()
  await b.writer.check()
  const here = b.db.sessions.find((item) => item.id === s.id)
  const stored = async () =>
    (await (await api.request('/api/workspace', {}, env)).json()).records.find((r) => r.id === s.id).metadata.team
  return { b, here, asked, stored, lists: () => lists, loaded: async () => (list.resolve(), await until(() => !b.arriving.size)) }
}
const names = (team) => team.map((agent) => agent.handle)

test('the models stay while the list loads, and work when it has', async (t) => {
  const { b, here, asked, stored, lists, loaded } = await twoDevices(t, 'own-1')
  assert.deepEqual(names(here.team), ['Rocket'])
  // A change of settings and a change in the session, both before the list is here.
  b.settings()
  b.use(here)
  b.input('Hi')
  await b.writer.flush()
  assert.deepEqual(names(here.team), ['Rocket'])
  assert.deepEqual(names(await stored()), ['Rocket'])
  await b.writer.check()
  assert.equal(lists(), 1, 'the list is asked for once')

  await loaded()
  b.settings()
  b.send()
  await until(() => !b.run)
  assert.deepEqual(asked, ['acme/rocket'])
  assert.deepEqual(names(here.team), ['Rocket'])
})

test('a message sent before the list is here waits for it', async (t) => {
  const { b, here, asked, loaded } = await twoDevices(t, 'own-2')
  b.use(here)
  b.input('Hi')
  b.send()
  b.send()
  assert.equal(here.input, 'Hi')
  await loaded()
  await until(() => asked.length && !b.run)
  assert.deepEqual(asked, ['acme/rocket'])
  assert.deepEqual(here.messages.map((m) => m.author), ['You', 'Rocket'], 'sent once')
  assert.deepEqual(names(here.team), ['Rocket'])
})

test('a model that the account does not have is still taken out', async (t) => {
  const { b, here, asked, loaded } = await twoDevices(t, 'own-3', [{ id: 'acme/other', name: 'Other' }])
  assert.deepEqual(names(here.team), ['Rocket'])
  await loaded()
  b.use(here)
  b.input('Hi')
  b.send()
  await until(() => !b.run)
  assert.ok(!asked.includes('acme/rocket'))
  assert.ok(!names(here.team).includes('Rocket'))
})
