import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

test('a refresh leaves the side panel as it was on a wide window, and closed on a narrow one', async (t) => {
  const runtime = { owner: 'test', display: 'Test', db: await memoryDatabase(), secret: '' }
  let narrow = false
  let blocked = false
  const storage = (saved = new Map()) => ({
    getItem(key) {
      if (blocked) throw new Error('blocked')
      return saved.get(key) ?? null
    },
    setItem(key, value) {
      if (blocked) throw new Error('blocked')
      saved.set(key, value)
    },
  })
  const session = new Map()
  const fake = {
    matchMedia: () => ({ matches: narrow }),
    addEventListener() {},
    document: { addEventListener() {}, getElementById: () => null },
    location: { hash: '#workspace', origin: 'http://localhost' },
    history: { pushState() {} },
    requestAnimationFrame: () => 1,
    sessionStorage: { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, v) },
    localStorage: storage(),
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, runtime))
  const refresh = async () => new Store(await openWorkspace())

  // The person accepted that this browser remembers such choices (ADR-0072).
  localStorage.setItem('tandem.cookies', 'yes')
  let page = await refresh()
  assert.equal(page.left, true, 'open the first time')
  page.toggle('left')
  page = await refresh()
  assert.equal(page.left, false, 'closed stays closed')
  page.toggle('right')
  page = await refresh()
  assert.equal(page.left, false, 'the other panel changes nothing')

  // Shared context is in the same panel (#343): the toggle closes it, and Synthesis takes its place.
  const shown = () => [page.right, page.contextOpen]
  page.toggle('right')
  page.showContext(true)
  page.toggle('right')
  assert.deepEqual(shown(), [false, false])
  page.showContext(true)
  page.openSynthesis(page.session)
  assert.deepEqual(shown(), [true, false])
  page.openSynthesis(page.session)
  assert.deepEqual(shown(), [true, false], 'it stays open')
  page.toggle('right')

  narrow = true
  page = await refresh()
  page.toggle('left')
  assert.equal(page.left, true)
  assert.equal((await refresh()).left, false, 'a narrow window starts without it')
  narrow = false
  page = await refresh()
  assert.equal(page.left, false, 'opening it on a narrow window changes nothing here')
  page.toggle('left')
  assert.equal((await refresh()).left, true, 'open stays open')

  blocked = true
  page = await refresh()
  page.toggle('left')
  assert.equal(page.left, false, 'works where the browser blocks storage')
})
