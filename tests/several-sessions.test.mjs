import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { beginEdit } from '../src/editor.ts'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

const sse = (text) =>
  new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n')
const until = async (check) => {
  for (let i = 0; i < 1000 && !check(); i++) await new Promise((r) => setTimeout(r, 5))
  assert.ok(check(), String(check))
}

// Each reply waits until the test lets it go.
async function workspace(t) {
  const db = await memoryDatabase()
  const env = { db, owner: 'ada', display: 'Ada', secret: Buffer.alloc(32, 1).toString('base64') }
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
  const world = { held: [], drafts: [], synthesis: 'no', draft: '# Plan\n\nFirst.\n\nSecond.' }
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path !== '/api/reply' && path !== '/api/synthesis') return api.request(path, init, env)
    const { prompt } = sentBody(init)
    if (path === '/api/synthesis') return (world.drafts.push(prompt), sse(world.draft))
    if (prompt.startsWith('Write a title')) return sse('Chat')
    if (prompt.includes('PICTURES: numbers, new or none')) return sse('PICTURES: none')
    if (prompt.includes('Reply with what is left, or NOTHING')) return sse('something')
    if (prompt.includes('Reply with the name or none')) return (await world.kind, sse('none'))
    if (prompt.startsWith('A person wrote the message below'))
      return sse('ASKED: GPT\nMENTIONED: none\nSYNTHESIS: ' + world.synthesis)
    return new Promise((done, fail) => {
      world.held.push({ prompt, answer: (text) => done(sse(text)) })
      init.signal?.addEventListener('abort', () => fail(init.signal.reason))
    })
  })
  const store = new Store(await openWorkspace())
  store.choose(['GPT'])
  const say = async (text) => {
    const n = world.held.length
    store.input(text)
    store.send()
    await until(() => world.held.length > n)
    return world.held.at(-1)
  }
  return { store, world, say }
}
const texts = (s) => s.messages.map((m) => m.text)

test('two sessions get replies at the same time, and each keeps its own (#313)', async (t) => {
  const { store, say } = await workspace(t)
  const first = store.session
  const one = await say('Plan a picnic')
  store.create()
  const second = store.session
  assert.notEqual(second, first)
  assert.equal(store.run, undefined, 'nothing runs on screen')
  const two = await say('Name a boat')
  assert.equal(store.runs.size, 2)

  // Stop only ends the one on screen.
  store.stop()
  assert.deepEqual([...store.runs.keys()], [first.id])
  const three = await say('Name a cat')
  three.answer('Mittens')
  await until(() => !store.run)
  assert.equal(store.runs.size, 1)
  one.answer('Bring cheese')
  await until(() => !store.runs.size)
  assert.deepEqual(texts(first), ['Plan a picnic', 'Bring cheese'])
  assert.deepEqual(texts(second), ['Name a boat', 'Name a cat', 'Mittens'])
  two.answer('Too late')
  await store.writer.flush()
  const saved = (await openWorkspace()).db.sessions
  for (const s of [first, second]) assert.deepEqual(texts(saved.find((x) => x.id === s.id)), texts(s))
})

test('a synthesis written in one session leaves what is open in another alone (#313)', async (t) => {
  const { store, world, say } = await workspace(t)
  const first = store.session
  world.synthesis = 'yes'
  const reply = await say('Plan a picnic and write the synthesis')
  store.create()
  store.show('history')
  reply.answer('I’ll write it.')
  await until(() => first.versions.length && !store.runs.size)
  assert.equal(store.modal, 'history')
  assert.equal(store.right, false)
  await store.writer.flush()
})

test('the synthesis is written after the message that was sent meanwhile (#313)', async (t) => {
  const { store, world, say } = await workspace(t)
  const s = store.session
  world.synthesis = 'yes'
  let free
  world.kind = new Promise((done) => (free = done))
  ;(await say('Plan a picnic and write the synthesis')).answer('I’ll write it.')
  await until(() => !store.run)
  const next = await say('And drinks?')
  free()
  await new Promise((r) => setTimeout(r, 50))
  assert.equal(world.drafts.length, 0, 'it waits for the reply')
  next.answer('Lemonade')
  await until(() => s.versions.length && !store.run)
  assert.equal(world.drafts.length, 1)
  assert.match(world.drafts[0], /Lemonade/)
  await store.writer.flush()
})

test('an open edit and unreviewed changes are built on, and nothing is lost (#313)', async (t) => {
  const { store, world, say } = await workspace(t)
  const s = store.session
  world.synthesis = 'yes'
  ;(await say('Plan a picnic and write the synthesis')).answer('I’ll write it.')
  await until(() => s.versions.length === 1 && !store.run)

  // The person is editing. Their words become a version, and the model works from them.
  beginEdit(s)
  s.workingDraft = '# Plan\n\nFirst.\n\nMy own words.'
  world.draft = '# Plan\n\nFirst.\n\nMy own words.\n\nThird.'
  ;(await say('Add a third point to the synthesis')).answer('I’ll add it.')
  await until(() => s.proposal && !store.run)
  assert.equal(s.workingDraft, undefined)
  assert.equal(s.versions.length, 2)
  assert.equal(s.versions[1].tag, 'Manual edit')
  assert.match(s.versions[1].text, /My own words/)
  assert.match(world.drafts.at(-1), /My own words/)

  // Those changes wait for review. The next request builds on them.
  world.draft = '# Plan\n\nFirst.\n\nMy own words.\n\nThird.\n\nFourth.'
  ;(await say('Add a fourth point to the synthesis')).answer('I’ll add it.')
  await until(() => world.drafts.length === 3 && !store.run)
  assert.match(world.drafts.at(-1), /Third\./)
  assert.match(s.proposal.text, /Third\.\s+Fourth\./)
  assert.equal(s.versions.length, 2)
  store.decideAll(true)
  assert.match(s.versions.at(-1).text, /My own words\.\s+Third\.\s+Fourth\./)
  await store.writer.flush()
})
