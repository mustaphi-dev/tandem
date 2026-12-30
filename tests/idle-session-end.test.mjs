import test from 'node:test'
import assert from 'node:assert/strict'
import { Store, refreshSignIn } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { onSessionEnded } from '../src/openrouter.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api, sessionEnded } from '../server/api.ts'

const guest = { owner: 'ada', name: 'Ada Lovelace', role: 'edit' }

// An open workspace on the in-memory server. `shared` answers the session poll.
async function workspace(t, shared) {
  const runtime = { owner: 'test', display: 'Test', db: await memoryDatabase(), secret: '' }
  const tab = new Map()
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    cancelAnimationFrame() {},
    document: { addEventListener() {}, hidden: false, getElementById: () => null },
    sessionStorage: { getItem: (key) => tab.get(key), setItem: (key, id) => tab.set(key, id) },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const polls = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path.startsWith('/api/shared/')) {
      polls.push(path)
      return shared()
    }
    return api.request(path, init, runtime)
  })
  const store = new Store(await openWorkspace())
  let ended = 0
  onSessionEnded(() => ended++)
  t.after(() => onSessionEnded(() => {}))
  return { store, polls, ended: () => ended }
}

test('a poll told the sign-in ended calls the ended handler once', async (t) => {
  const { store, polls, ended } = await workspace(t, sessionEnded)
  store.session.shared = true
  await store.poll()
  assert.equal(polls.length, 1)
  assert.equal(ended(), 1)
})

test('a poll for a guest session the host stopped sharing still forgets it', async (t) => {
  const { store, ended } = await workspace(t, () => Response.json({ error: 'Not found.' }, { status: 404 }))
  const s = store.session
  s.guest = guest
  s.title = 'Trip plan'
  await store.poll()
  assert.ok(!store.db.sessions.includes(s))
  assert.equal(store.notice, 'Ada Lovelace stopped sharing “Trip plan”')
  assert.equal(ended(), 0)
})

test('a 404 on the owner’s own shared session does not forget it', async (t) => {
  const { store } = await workspace(t, () => Response.json({ error: 'Not found.' }, { status: 404 }))
  const s = store.session
  s.shared = true
  await store.poll()
  assert.ok(store.db.sessions.includes(s))
  assert.equal(store.notice, '')
})

test('a poll that fails another way changes nothing', async (t) => {
  const { store, ended } = await workspace(t, () => Response.json({ error: 'Busy.' }, { status: 503 }))
  const s = store.session
  s.guest = guest
  await store.poll()
  assert.ok(store.db.sessions.includes(s))
  assert.equal(ended(), 0)
})

test('a token refresh that gets no token calls the ended handler', async () => {
  let ended = 0
  await refreshSignIn(() => ended++, async () => '')
  assert.equal(ended, 1)
})

test('a token refresh that gets a token, or fails to reach the server, does not', async () => {
  let ended = 0
  await refreshSignIn(() => ended++, async () => 'header.payload.signature')
  await refreshSignIn(
    () => ended++,
    async () => {
      throw new TypeError('Failed to fetch')
    },
  )
  assert.equal(ended, 0)
})
