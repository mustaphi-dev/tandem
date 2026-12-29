import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { openWorkspace } from '../src/storage.ts'
import { Store } from '../src/store.ts'

const turn = (id) => ({ id, author: 'You', text: id, time: 1 })
const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }

for (const who of ['ada', 'bea'])
  test(`a message ${who} has not saved yet is kept when another one arrives first`, async (t) => {
    const db = await memoryDatabase()
    const as = (owner) => ({ db, owner, display: owner, secret: '' })
    const call = async (owner, method, path, body) =>
      (
        await api.request('/api/' + path, { method, headers, body: body && JSON.stringify(body) }, as(owner))
      ).json()
    await call('ada', 'PUT', 'records/s1', {
      revision: '',
      metadata: { title: 'Trip', shared: true, team: [], context: {} },
      messages: [turn('t1')],
      versions: [],
    })
    const { token } = await call('ada', 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
    await call('bea', 'POST', 'join', { token, name: 'Bea' })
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
    t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, as(who)))
    const store = new Store(await openWorkspace())
    t.after(() => clearTimeout(store.timer))
    store.db.active = 's1'
    const s = store.session
    assert.equal(s.id, 's1')
    // As in `begin`: shown at once, and saved after a model has read who is asked.
    s.messages.push(turn('mine'))
    const other = who === 'ada' ? 'bea' : 'ada'
    await call(other, 'POST', 'shared/ada/s1/turns', { name: other, messages: [turn('theirs')] })
    await store.poll()
    store.save(s)
    await store.writer.flush()
    const saved = (await call('ada', 'GET', 'shared/ada/s1')).messages.map((m) => m.id)
    assert.deepEqual(saved, ['t1', 'theirs', 'mine'])
    // The page shows the order everyone else sees.
    assert.deepEqual(
      s.messages.map((m) => m.id),
      saved,
    )
  })
