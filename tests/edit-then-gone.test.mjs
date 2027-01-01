// A session can go away while one of its messages is being edited (#325).
import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

/** A tab with one session, where the person wrote “Half a thought” and then chose Edit on “First”. */
async function editing(t) {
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
  t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, env))
  const load = async () => new Store(await openWorkspace())
  const store = await load()
  const s = store.session
  s.title = 'Trip'
  s.messages.push({ id: 'm1', author: 'You', text: 'First', time: 1 })
  store.input('Half a thought')
  await store.writer.flush()
  store.edit(s.messages[0])
  assert.equal(s.input, 'First')
  return { store, s, load }
}
/** Another session is open, it works, and nothing of the edit is in it. */
function movedOn(store, s) {
  assert.ok(store.session, 'a session is open')
  assert.notEqual(store.session.id, s.id)
  assert.equal(store.editing, undefined)
  assert.equal(store.session.input, '')
  store.input('Next')
  assert.equal(store.session.input, 'Next')
  assert.equal(store.error, '')
}

test('deleting it opens another session', async (t) => {
  const { store, s, load } = await editing(t)
  store.deleteSession(s)
  movedOn(store, s)
  await store.writer.flush()
  assert.ok(!(await load()).db.sessions.some((item) => item.id === s.id), 'it stays deleted')
})

test('locking it keeps what was in the message box before the edit', async (t) => {
  const { store, s, load } = await editing(t)
  await store.setPin('1234')
  await store.lockSession(s)
  movedOn(store, s)
  const again = await load()
  assert.ok(!again.db.sessions.some((item) => item.id === s.id))
  await again.openLocked('1234')
  const opened = again.db.sessions.find((item) => item.id === s.id)
  assert.equal(opened.input, 'Half a thought')

  // The same when the locked sessions are put away again.
  again.use(opened)
  again.edit(opened.messages[0])
  await again.closeLocked()
  movedOn(again, opened)
  const last = await load()
  await last.openLocked('1234')
  assert.equal(last.db.sessions.find((item) => item.id === s.id).input, 'Half a thought')
})

test('deleting or locking it in another tab opens another session here', async (t) => {
  for (const how of ['deleteSession', 'lockSession']) {
    const { store, s, load } = await editing(t)
    await store.writer.flush()
    const other = await load()
    if (how === 'lockSession') await other.setPin('1234')
    await other[how](other.db.sessions.find((item) => item.id === s.id))
    await other.writer.flush()
    await store.writer.check()
    movedOn(store, s)
    await store.writer.flush()
    assert.ok(!(await load()).db.sessions.some((item) => item.id === s.id), 'it does not come back')
  }
})
