import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memberNames } from '../src/models.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { sentBody } from './sent-body.mjs'

const sse = (text) =>
  new Response(
    'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
  )
async function workspace(t) {
  const db = await memoryDatabase()
  const env = { db, owner: 'ada', display: 'Ada', secret: Buffer.alloc(32, 1).toString('base64') }
  const tab = new Map()
  const events = {}
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener: (name, fn) => (events[name] = fn),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, hidden: false, getElementById: () => null },
    sessionStorage: { getItem: (k) => tab.get(k) ?? null, setItem: (k, v) => tab.set(k, v) },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  const prompts = []
  const paths = []
  let held
  // From here on, model calls wait until the test lets them go.
  const hold = () => (held = [])
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    paths.push(path)
    if (path !== '/api/reply') return api.request(path, init, env)
    prompts.push(sentBody(init).prompt)
    if (held) await new Promise((go) => held.push(go))
    return sse('Secret answer.')
  })
  const load = async () => new Store(await openWorkspace())
  // Every row of every table, as text.
  const stored = async () => {
    const [tables] = await db.atomic([
      sql`select table_name as name from information_schema.tables where table_schema='tandem'`,
    ])
    const rows = await db.atomic(
      tables.map(({ name }) => sql.raw(`select row_to_json(t)::text as row from tandem."${name}" t`)),
    )
    assert.ok(tables.length > 5)
    return rows.flat().map(({ row }) => row).join('\n')
  }
  return { store: await load(), load, prompts, paths, stored, events, hold }
}
const say = async (store, text) => {
  store.input(text)
  store.send()
  for (let i = 0; i < 200 && store.run; i++) await new Promise((r) => setTimeout(r, 5))
  await store.writer.flush()
}
const leaves = (events) => {
  let asked = false
  events.beforeunload({ preventDefault: () => (asked = true) })
  return asked
}

test('nothing in a temporary session is stored, listed or carried to the next session', async (t) => {
  const { store, load, prompts, stored, events } = await workspace(t)
  store.choose(['Mistral', 'DeepSeek'])
  await store.toggleTemporary()
  assert.equal(store.session, store.temporary)
  assert.deepEqual(memberNames(store.upcoming), ['GPT'], 'starts with GPT-OSS')
  await store.toggleTemporary()
  const usual = memberNames(store.upcoming)
  assert.deepEqual(usual.toSorted(), ['DeepSeek', 'Mistral'], 'the usual models come back after it')
  await store.toggleTemporary()
  await store.writer.flush()
  assert.equal(leaves(events), false, 'nothing to lose yet')

  store.choose(['DeepSeek', 'Mistral'])
  store.setRole(store.session, 'Mistral', { name: 'Secret role', task: 'Secret task' })
  store.session.context.brief = 'Secret brief'
  await say(store, 'Secret question')
  const s = store.session
  assert.ok(s.messages.length >= 3)
  store.publish(s, { text: 'Secret draft', tag: 'Draft', time: 1, at: 0, context: '{}' })
  store.publish(s, { text: 'Secret draft two', tag: 'Draft', time: 2, at: 0, context: '{}' })
  await store.deleteVersion(s.versions[0])
  assert.equal(s.versions.length, 1)
  await store.writer.flush()

  assert.equal(store.error, '')
  assert.doesNotMatch(await stored(), /secret/i)
  assert.ok(!store.history.includes(s) && !store.db.sessions.includes(s))
  assert.equal(store.pageTitle, 'Temporary session', 'the browser keeps page titles')
  assert.ok(!prompts.some((p) => p.startsWith('Write a title')), 'no model reads it for a title')
  assert.equal(leaves(events), true)

  const again = await load()
  assert.equal(again.temporary, undefined)
  assert.deepEqual(memberNames(again.upcoming), usual)
  assert.deepEqual(again.history, [])
})

test('leaving a temporary session asks first, and loses it only on yes', async (t) => {
  const { store } = await workspace(t)
  await say(store, 'An ordinary question')
  const old = store.session
  store.create()
  await store.toggleTemporary()
  await say(store, 'Secret question')
  const s = store.temporary

  store.use(old)
  assert.equal(store.modal, 'leave')
  assert.equal(store.session, s)
  store.show(null)
  assert.equal(store.leaving, undefined)
  store.openSynthesis(old)
  assert.equal(store.right, false, 'no panel opens over the question')
  assert.equal(store.session, s)

  store.leaving()
  assert.equal(store.session, old)
  assert.equal(store.temporary, undefined)
  assert.deepEqual(store.history, [old])

  // Unsent text counts too. An empty one goes without a question.
  store.create()
  await store.toggleTemporary()
  store.input('Half a thought')
  store.create()
  assert.equal(store.modal, 'leave')
  store.show(null)
  store.input('')
  store.use(old)
  assert.equal(store.session, old)
})

test('a kept session is saved whole', async (t) => {
  const { store, load } = await workspace(t)
  await store.toggleTemporary()
  await say(store, 'Plan a trip')
  const s = store.session
  store.publish(s, { text: 'The plan', tag: 'Draft', time: 1, at: 0, context: '{}' })
  store.keep()
  assert.equal(store.session, s)
  await say(store, 'And the budget?')
  assert.equal(store.error, '')
  const saved = (await load()).db.sessions.find((item) => item.id === s.id)
  assert.equal(saved.title, 'Plan a trip')
  assert.deepEqual(
    saved.messages.map((m) => m.text),
    s.messages.map((m) => m.text),
  )
  assert.equal(saved.versions[0].text, 'The plan')
})

test('from a session with messages it opens a new one and leaves that session alone (#343)', async (t) => {
  const { store, load, stored } = await workspace(t)
  await say(store, 'Ordinary question')
  const old = store.session
  store.input('Half a thought')
  await store.toggleTemporary()
  assert.ok(store.temporary)
  assert.equal(store.session, store.temporary)
  assert.equal(store.session.input, '', 'the draft stays where it was typed')
  await say(store, 'Secret question')
  assert.equal(store.session.messages.length, 2)
  assert.doesNotMatch(await stored(), /Secret question/)
  const saved = (await load()).db.sessions.find((s) => s.id === old.id)
  assert.equal(saved.messages.length, 2)
  assert.equal(saved.input, 'Half a thought')
})

test('what was typed comes along when the session on screen turns temporary, and back', async (t) => {
  const { store, load, stored } = await workspace(t)
  store.input('Secret thought')
  await store.writer.flush()
  assert.match(await stored(), /Secret thought/)
  await store.toggleTemporary()
  assert.equal(store.session.input, 'Secret thought')
  await store.writer.flush()
  assert.equal(store.error, '')
  assert.doesNotMatch(await stored(), /Secret thought/)

  store.choose(['DeepSeek', 'Mistral'])
  await store.toggleTemporary()
  assert.equal(store.temporary, undefined)
  assert.equal(store.session.input, 'Secret thought')
  assert.deepEqual(store.session.team, [], 'models chosen in it stay behind')
  await store.writer.flush()
  assert.equal((await load()).session.input, 'Secret thought')
})

test('deleting a temporary session opens an empty one', async (t) => {
  const { store } = await workspace(t)
  await store.toggleTemporary()
  await say(store, 'Secret question')
  store.deleteSession(store.session)
  assert.equal(store.temporary, undefined)
  assert.deepEqual(store.session.messages, [])
  assert.equal(store.modal, null)
})

// Shared context saves what was typed once more when it closes, and it closes after the session is gone (#321).
test('closing Shared context after a temporary session ended stores nothing', async (t) => {
  const { store, stored } = await workspace(t)
  await say(store, 'An ordinary question')
  const old = store.session
  store.create()
  await store.toggleTemporary()
  await say(store, 'Secret question')
  const s = store.temporary
  store.showContext(true)
  s.context = { ...s.context, brief: 'Secret brief' }
  store.save(s)
  store.use(old, true)
  store.save(s)
  await store.writer.flush()
  assert.equal(store.session, old)
  assert.equal(store.error, '')
  assert.doesNotMatch(await stored(), /secret (question|brief|plan)/i)
})

/** Sends a message and waits until it is being read, before any model answers. `go` ends the reading. */
async function reading(store, text, held) {
  store.input(text)
  store.send()
  const run = store.run
  for (let i = 0; i < 200 && !held.length; i++) await new Promise((r) => setTimeout(r, 5))
  assert.ok(run && held.length, 'the message is being read')
  return async () => {
    for (const go of held.splice(0)) go()
    await new Promise((r) => setTimeout(r, 50))
    await store.writer.flush()
  }
}

test('leaving a temporary session while a message is being read stores nothing', async (t) => {
  const { store, stored, hold } = await workspace(t)
  await say(store, 'An ordinary question')
  const old = store.session
  store.create()
  await store.toggleTemporary()
  const go = await reading(store, 'Secret plan. Write the synthesis', hold())
  store.use(old, true)
  await go()
  assert.equal(store.error, '')
  assert.doesNotMatch(await stored(), /secret (question|brief|plan)/i)
})

test('a deleted session stays deleted when Shared context closes after it', async (t) => {
  const { store, load, stored } = await workspace(t)
  await say(store, 'Secret question')
  const s = store.session
  store.showContext(true)
  s.context = { ...s.context, brief: 'Secret brief' }
  store.save(s)
  await store.writer.flush()
  assert.match(await stored(), /Secret brief/)
  store.deleteSession(s)
  store.save(s)
  await store.writer.flush()
  assert.equal(store.error, '')
  assert.doesNotMatch(await stored(), /secret (question|brief|plan)/i)
  assert.deepEqual((await load()).history, [])
})

test('a session deleted right after Stop stays deleted', async (t) => {
  for (const sent of [false, true]) {
    const { store, load, stored, hold } = await workspace(t)
    await say(store, 'Secret question')
    const s = store.session
    const go = await reading(store, 'Secret plan. Write the synthesis', hold())
    store.stop()
    store.deleteSession(s)
    // The delete can be on the server before the reading ends, or still wait.
    if (sent) await store.writer.flush()
    await go()
    assert.equal(store.error, '')
    assert.doesNotMatch(await stored(), /secret (question|brief|plan)/i)
    assert.deepEqual((await load()).history, [])
  }
})
