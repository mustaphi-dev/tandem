import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { current, latestRound, setAside } from '../core/turns.ts'
import { buildPrompt } from '../core/prompt.ts'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import { appendTurns, invite, join, readShared } from '../server/sharing.ts'
import { api } from '../server/api.ts'

const turn = (id, author, replaces) => ({
  id,
  author,
  text: 'text ' + id,
  time: 1,
  ...(replaces && { replaces }),
})
const ids = (turns) => turns.map((m) => m.id).join(' ')

test('a replacement takes the place of the earliest turn it replaces', () => {
  const plain = [turn('q', 'You'), turn('a', 'GPT'), turn('b', 'Mistral')]
  assert.equal(current(plain), plain)
  assert.equal(ids(current([...plain, turn('a2', 'GPT', ['a'])])), 'q a2 b')
  assert.equal(ids(current([...plain, turn('a2', 'GPT', ['a']), turn('a3', 'GPT', ['a2'])])), 'q a3 b')
  const edited = [
    turn('p', 'You'),
    turn('o', 'GPT'),
    ...plain,
    turn('q2', 'You', ['q', 'a', 'b']),
    turn('c', 'GPT'),
  ]
  assert.equal(ids(current(edited)), 'p o q2 c')
  assert.equal(ids(latestRound(edited)), 'q2 c')
})
test('a turn cannot replace itself, a later turn or one that is missing', () => {
  assert.equal(ids(current([turn('a', 'You', ['a', 'b', 'x']), turn('b', 'GPT')])), 'a b')
  // A synthesis reads only the turns after the last draft, which may not hold the replaced one.
  assert.equal(ids(current([turn('b', 'GPT'), turn('a2', 'GPT', ['a'])])), 'b a2')
})

const sse = (text) =>
  new Response(
    'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
  )
async function workspace(t, answer) {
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
  const prompts = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path !== '/api/reply') return api.request(path, init, env)
    const { prompt } = sentBody(init)
    if (prompt.startsWith('Write a title')) return sse('Trip')
    prompts.push(prompt)
    return answer(prompts.length)
  })
  return { store: new Store(await openWorkspace()), prompts }
}
const idle = async (store) => {
  for (let i = 0; i < 100 && store.run; i++) await new Promise((r) => setTimeout(r, 5))
}

test('trying a reply again keeps its place, sees only what came before it and survives a reload', async (t) => {
  const { store, prompts } = await workspace(t, (n) =>
    n === 5 ? Response.json({ error: 'Busy' }, { status: 429 }) : sse('Answer ' + n + '.'),
  )
  store.choose(['GPT', 'DeepSeek', 'Mistral'])
  store.input('Plan a trip')
  store.send()
  await idle(store)
  const s = store.session
  store.redo(s.messages[2])
  await idle(store)
  const texts = () => current(store.session.messages).map((m) => m.text)
  assert.deepEqual(texts(), ['Plan a trip', 'Answer 1.', 'Answer 4.', 'Answer 3.'])
  assert.match(prompts[3], /Answer 1\./)
  assert.doesNotMatch(prompts[3], /Answer 2\.|Answer 3\./)
  // A retry that fails keeps the reply the person has.
  store.redo(current(s.messages)[1])
  await idle(store)
  assert.deepEqual(texts(), ['Plan a trip', 'Answer 1.', 'Answer 4.', 'Answer 3.'])
  assert.match(store.notice, /Couldn’t get a new reply/)
  await store.writer.flush()
  const { db } = await openWorkspace()
  const saved = db.sessions.find((item) => item.id === s.id)
  assert.equal(saved.messages.length, 5)
  assert.equal(current(saved.messages)[2].text, 'Answer 4.')
})

test('editing a message replaces it and its replies, and gives back the unsent text', async (t) => {
  const { store, prompts } = await workspace(t, (n) => sse('Answer ' + n + '.'))
  store.choose(['GPT', 'Mistral'])
  store.input('Plan a trip to Rome')
  store.send()
  await idle(store)
  const s = store.session
  store.input('unsent')
  store.edit(s.messages[0])
  assert.equal(s.input, 'Plan a trip to Rome')
  store.cancelEdit()
  assert.equal(s.input, 'unsent')
  store.edit(s.messages[0])
  store.input('Plan a trip to Oslo')
  store.send()
  await idle(store)
  assert.equal(s.input, 'unsent')
  assert.equal(store.editing, undefined)
  assert.deepEqual(
    current(s.messages).map((m) => m.text),
    ['Plan a trip to Oslo', 'Answer 3.', 'Answer 4.'],
  )
  assert.doesNotMatch(prompts[2] + prompts[3], /Rome|Answer 1\./)
  assert.doesNotMatch(buildPrompt(s, s.team[0], 'synthesis'), /Rome|Answer 1\./)
})

test('a collaborator can replace replies and their own messages, not other people’s', async () => {
  const db = await memoryDatabase()
  const team = [{ handle: 'GPT', family: 'GPT' }]
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Trip', team },
    messages: [turn('q', 'You'), turn('a', 'GPT')],
    versions: [],
  })
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  const add = (messages) => appendTurns(db, 'ada', 's1', 'bea', 'Bea', messages)
  await add([turn('b', 'You'), turn('a2', 'GPT', ['q', 'a']), turn('x', 'You', ['q'])])
  await add([turn('b2', 'You', ['b'])])
  const { messages } = await readShared(db, 'ada', 's1', 'ada', 0)
  assert.equal(ids(current(messages)), 'q a2 b2 x')
})

test('choosing an answer leaves the others out of later prompts until it is undone', async (t) => {
  const { store, prompts } = await workspace(t, (n) => sse('Answer ' + n + '.'))
  store.choose(['GPT', 'Mistral'])
  store.input('/parallel Plan a trip')
  store.send()
  await idle(store)
  const s = store.session
  const [asked, ...replies] = s.messages
  assert.equal(asked.parallel, true)
  const kept = replies.find((m) => m.author === 'Mistral')
  const other = replies.find((m) => m.author === 'GPT')
  store.pick(asked, kept)
  store.input('@GPT Go on')
  store.send()
  await idle(store)
  assert.ok(prompts.at(-1).includes(kept.text) && !prompts.at(-1).includes(other.text))
  assert.ok(!buildPrompt(s, s.team[0], 'synthesis').includes(other.text))
  store.pick(asked)
  assert.ok(buildPrompt(s, s.team[0], 'synthesis').includes(other.text))
  // A choice whose reply is gone hides nothing.
  assert.equal(setAside(s.messages, { [asked.id]: 'missing' }).size, 0)
})
test('trying the chosen answer again keeps it chosen', async (t) => {
  const { store } = await workspace(t, (n) => sse('Answer ' + n + '.'))
  store.choose(['GPT', 'Mistral'])
  store.input('/parallel Plan a trip')
  store.send()
  await idle(store)
  const s = store.session
  store.pick(s.messages[0], s.messages[1])
  store.redo(s.messages[1])
  await idle(store)
  assert.equal(s.picks[s.messages[0].id], s.messages.at(-1).id)
  assert.equal(setAside(current(s.messages), s.picks).size, 1)
})
