import test from 'node:test'
import assert from 'node:assert/strict'
import { connectedModels, keepModel } from '../src/library.js'
import { refreshAccount } from '../src/openrouter.ts'
import { openWorkspace } from '../src/storage.ts'
import { Store } from '../src/store.ts'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'

test('the picker offers every model of every connected account, and adds one under a free name', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { accountId } = JSON.parse(options.body)
    const id = accountId === 'tandem' ? 'deepseek/deepseek-v3.2' : 'anthropic/claude-opus'
    return Response.json({ data: [{ id, name: 'Model' }] })
  })
  await refreshAccount('tandem')
  await refreshAccount('mine')
  const models = connectedModels([{ id: 'tandem' }, { id: 'mine' }, { id: 'signed-out' }])
  assert.deepEqual(
    models.map((m) => [m.accountId, m.modelId]),
    [
      ['tandem', 'deepseek/deepseek-v3.2'],
      ['mine', 'anthropic/claude-opus'],
    ],
  )
  const library = { team: [], roles: {} }
  // The session still has a Claude that was removed from My models.
  const session = { team: [{ handle: 'Claude', family: 'Claude' }], roles: {} }
  const handle = keepModel(library, session, models[1])
  assert.notEqual(handle, 'Claude')
  assert.equal(library.team[0].accountId, 'mine')
  assert.deepEqual(library.roles[handle], { name: '', task: '' })
})

test('a model chosen to respond first is saved to My models once, and the choice is kept', async (t) => {
  const env = { db: await memoryDatabase(), owner: 'alice', display: 'Alice' }
  const globals = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, hidden: false },
    sessionStorage: { getItem: () => null, setItem() {} },
  }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, env))
  const store = new Store(await openWorkspace())
  const before = store.db.library.team.length
  const model = {
    family: 'Claude',
    accountId: 'mine',
    modelId: 'anthropic/claude-opus',
    name: 'Claude Opus',
  }
  store.leadWith(model)
  assert.equal(store.db.library.team.length, before + 1)
  assert.equal(store.db.defaults.lead, store.db.library.team.at(-1).handle)
  await store.writer.flush()
  const saved = (await openWorkspace()).db
  assert.equal(saved.defaults.lead, store.db.defaults.lead)
  assert.equal(saved.library.team.at(-1).modelId, model.modelId)
  store.leadWith('')
  assert.equal(store.db.defaults.lead, '')
  assert.equal(store.db.library.team.length, before + 1)
  await store.writer.flush()
})
