// A reply from a model that stands in for a guest is kept for everyone (#327, ADR-0068).
import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { isModelName } from '../src/models.ts'
import { memoryDatabase } from '../server/memory.ts'
import { invite, join } from '../server/sharing.ts'
import { api } from '../server/api.ts'

const webp = 'data:image/webp;base64,' + Buffer.from('RIFF0000WEBPVP8 test').toString('base64')
const sse = (text) =>
  new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n')

async function world(t) {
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
  const db = await memoryDatabase()
  let owner = 'ada'
  t.mock.method(globalThis, 'fetch', async (path, init) =>
    path === '/api/reply' ? sse('A shop.') : api.request(path, init, { db, owner, display: owner, secret: '' }),
  )
  const open = async (who) => ((owner = who), new Store(await openWorkspace()))
  return { db, open }
}

test('a guest’s photo is answered by a model that stands in, and everyone keeps the reply', async (t) => {
  const { db, open } = await world(t)
  const ada = await open('ada')
  ada.choose(['GPT'])
  ada.input('hi')
  await ada.writer.flush()
  const { id } = ada.session
  await join(db, 'bea', 'Bea', await invite(db, 'ada', id, 'Ada'))

  const bea = await open('bea')
  bea.use(bea.db.sessions.find((s) => s.id === id))
  const s = bea.session
  assert.equal(s.guest.role, 'edit')
  s.images = { '0123456789abcdef': webp }
  s.attachments = [{ kind: 'image', id: '0123456789abcdef', name: 'Shop' }]
  bea.input('What is this?')
  bea.send()
  for (let i = 0; i < 200 && bea.run; i++) await new Promise((r) => setTimeout(r, 5))
  const reply = s.messages.at(-1)
  assert.equal(reply.text, 'A shop.')
  assert.notEqual(reply.author, 'GPT')
  assert.deepEqual(s.team.map((a) => a.handle), ['GPT'], 'the choice of models stays')
  await bea.writer.flush()
  assert.equal(bea.error, '')

  for (const who of ['bea', 'ada']) {
    const again = await open(who)
    const { messages } = again.db.sessions.find((item) => item.id === id)
    assert.deepEqual(messages.map((m) => m.author), ['You', reply.author], who)
  }
})

test('a guest is only offered a stand-in whose reply the server keeps', async (t) => {
  const { open } = await world(t)
  const store = await open('ada')
  const named = { handle: 'Sarah', family: 'Claude', accountId: 'tandem', modelId: 'x/y', name: 'Claude' }
  Object.defineProperty(store, 'pool', { value: { team: [named], roles: {} } })
  const any = () => true
  assert.equal(store.standIn((a) => a.handle === 'Sarah')?.handle, 'Sarah')
  store.session.guest = { owner: 'bob', name: 'Bob', role: 'edit' }
  assert.equal(store.standIn((a) => a.handle === 'Sarah'), undefined)
  assert.ok(isModelName(store.standIn(any).handle))
})

test('only names from Tandem’s own list count as a model’s', () => {
  for (const name of ['GPT', 'gpt', 'GPT-2', 'Mistral-12']) assert.ok(isModelName(name), name)
  for (const name of ['', 'You', 'Sarah', 'GPT-', 'GPT2', 'GPT-2-Sarah', 'Sarah-GPT', 'GPT 2', 'GPT-2\n'])
    assert.ok(!isModelName(name), JSON.stringify(name))
})
