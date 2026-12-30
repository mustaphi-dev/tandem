import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { openWorkspace } from '../src/storage.ts'
import { Store } from '../src/store.ts'
import { sentBody } from './sent-body.mjs'

const turn = (id) => ({ id, author: 'You', text: id, time: 1 })
const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }

// A session ada shares with bea, open in the app as `who`. `during` runs around each write.
async function open(t, who) {
  const db = await memoryDatabase()
  const as = (owner) => ({ db, owner, display: owner, secret: '' })
  const call = async (owner, method, path, body) => {
    const init = { method, headers, body: body && JSON.stringify(body) }
    const response = await api.request('/api/' + path, init, as(owner))
    assert.equal(response.status, 200)
    return response.json()
  }
  const save = (revision, messages) =>
    call('ada', 'PUT', 'records/s1', {
      revision,
      metadata: { title: 'Trip', shared: true, team: [], context: {} },
      messages,
      versions: [],
    })
  const { revision } = await save('', [turn('t1')])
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
  const during = {}
  // Each runs once, on the first write that carries messages.
  const run = async (when, init) => {
    if (!during[when] || !init?.body || !sentBody(init).messages?.length) return
    const step = during[when]
    delete during[when]
    await step()
  }
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    await run('before', init)
    const response = await api.request(path, init, as(who))
    await run('after', init)
    // Once, when a check has been answered and the page does not have the answer yet.
    if (during.read && path.includes('?after=')) {
      const step = during.read
      delete during.read
      await step()
    }
    return response
  })
  const store = new Store(await openWorkspace())
  t.after(() => clearTimeout(store.timer))
  store.db.active = 's1'
  const s = store.session
  assert.equal(s.id, 's1')
  const other = who === 'ada' ? 'bea' : 'ada'
  const flush = async () => {
    store.save(s)
    await store.writer.flush()
  }
  // The page and the server hold the same messages in the same order.
  const same = async (expected) => {
    const server = (await call('ada', 'GET', 'shared/ada/s1')).messages.map((m) => m.id)
    assert.deepEqual(server, expected)
    assert.deepEqual(
      s.messages.map((m) => m.id),
      server,
    )
    assert.equal(store.error || '', '')
  }
  return {
    store,
    during,
    flush,
    same,
    write: (id) => s.messages.push(turn(id)),
    arrive: (...ids) =>
      call(other, 'POST', 'shared/ada/s1/turns', { name: other, messages: ids.map(turn) }),
    importLong: (messages) => save(revision, messages),
  }
}

for (const who of ['ada', 'bea']) {
  test(`a message ${who} has not saved yet is kept when another one arrives first`, async (t) => {
    const x = await open(t, who)
    // As in `begin`: shown at once, and saved after a model has read who is asked.
    x.write('mine')
    await x.arrive('theirs')
    await x.store.poll()
    await x.flush()
    await x.same(['t1', 'theirs', 'mine'])
  })

  test(`${who} sees a message that was stored before their own in its place`, async (t) => {
    const x = await open(t, who)
    await x.arrive('o1')
    x.write('m1')
    await x.flush()
    await x.store.poll()
    await x.same(['t1', 'o1', 'm1'])
    // Several at once, with one of their own still waiting.
    await x.arrive('o2', 'o3')
    x.write('m2')
    await x.flush()
    x.write('m3')
    await x.arrive('o4')
    await x.store.poll()
    await x.flush()
    await x.store.poll()
    await x.same(['t1', 'o1', 'm1', 'o2', 'o3', 'm2', 'o4', 'm3'])
  })

  test(`messages stay in order for ${who} when their own is saved during a check`, async (t) => {
    const x = await open(t, who)
    await x.arrive('question')
    x.write('m1')
    x.during.read = async () => {
      await x.arrive('answer')
      await x.flush()
    }
    await x.store.poll()
    await x.store.poll()
    await x.same(['t1', 'question', 'answer', 'm1'])
    // The same without anything new after it.
    await x.arrive('o1')
    x.write('m2')
    x.during.read = x.flush
    await x.store.poll()
    await x.store.poll()
    await x.same(['t1', 'question', 'answer', 'm1', 'o1', 'm2'])
  })

  test(`messages stay in order for ${who} when a check runs during a save`, async (t) => {
    const x = await open(t, who)
    x.write('m1')
    // Before the server has stored m1.
    x.during.before = async () => {
      await x.arrive('o1', 'o2')
      await x.store.poll()
      x.write('m2')
    }
    await x.flush()
    await x.arrive('o3')
    await x.store.poll()
    await x.flush()
    await x.same(['t1', 'o1', 'o2', 'm1', 'o3', 'm2'])
    // After it was stored, and before the answer.
    x.write('m3')
    x.during.after = async () => {
      await x.arrive('o4')
      await x.store.poll()
    }
    await x.flush()
    await x.flush()
    await x.same(['t1', 'o1', 'o2', 'm1', 'o3', 'm2', 'm3', 'o4'])
  })

  test(`${who}’s messages are saved in order after failed saves and several checks`, async (t) => {
    const x = await open(t, who)
    const fail = () => {
      throw new Error('offline')
    }
    x.write('m1')
    x.during.before = fail
    await x.flush()
    await x.arrive('o1')
    await x.store.poll()
    x.write('m2')
    x.during.before = fail
    await x.flush()
    await x.arrive('o2')
    await x.store.poll()
    await x.flush()
    await x.same(['t1', 'o1', 'o2', 'm1', 'm2'])
  })
}

test('a guest can go on after the owner imported a long chat during a save', async (t) => {
  const x = await open(t, 'bea')
  // The server refuses more than 100 messages from a guest at once.
  const many = Array.from({ length: 150 }, (_, i) => 'i' + i)
  x.write('m1')
  x.during.before = async () => {
    await x.importLong(many.map(turn))
    await x.store.poll()
  }
  await x.flush()
  x.write('m2')
  await x.flush()
  await x.same(['t1', ...many, 'm1', 'm2'])
})
