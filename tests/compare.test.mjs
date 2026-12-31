import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { comparable, comparePrompt, parseComparison } from '../src/compare.ts'
import { applyShared } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { writeRecord } from '../server/database.ts'
import { invite, join } from '../server/sharing.ts'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'

const long = 'A considered answer with enough detail to compare. '.repeat(4)
const reply = (author, text = long, x = {}) => ({ id: author, author, text, time: 1, ...x })
const lines = [
  'AGREE: Ask for blockers first. | GPT, @DeepSeek',
  'DIFFER: Is an account needed? | GPT: Only to share | @deepseek: Yes, from the start',
].join('\n')

test('only rounds with two substantial replies from different models are compared', () => {
  assert.equal(comparable([reply('GPT'), reply('DeepSeek')]).length, 2)
  assert.deepEqual(comparable([reply('GPT'), reply('DeepSeek', 'Hi! How can I help?')]), [])
  assert.deepEqual(comparable([reply('GPT'), reply('DeepSeek', long, { error: 'x' })]), [])
  assert.deepEqual(comparable([reply('GPT'), reply('GPT')]), [])
  assert.deepEqual(comparable([reply('GPT'), undefined]), [])
})

test('the prompt holds the request and every answer, each cut to a limit', () => {
  const prompt = comparePrompt('q'.repeat(9000), [reply('GPT', 'a'.repeat(9000)), reply('Mistral')])
  assert.ok(prompt.length < 7000)
  assert.match(prompt, /only these names: GPT, Mistral\./)
})

test('a comparison keeps only plain points and models that replied', () => {
  assert.deepEqual(parseComparison(lines, ['GPT', 'DeepSeek']), {
    agree: [],
    differ: [
      {
        point: 'Is an account needed?',
        views: [
          { name: 'GPT', view: 'Only to share' },
          { name: 'DeepSeek', view: 'Yes, from the start' },
        ],
      },
    ],
  })
  // One side invented, or both sides the same: not a difference.
  assert.equal(parseComparison('DIFFER: Q? | GPT: Yes | Claude: No', ['GPT', 'DeepSeek']), undefined)
  assert.equal(parseComparison('DIFFER: Q? | GPT: Yes | DeepSeek: Yes', ['GPT', 'DeepSeek']), undefined)
  // Silence is not a view.
  for (const said of [
    'No mention',
    'No specific duration mentioned',
    'Not specified',
    'Doesn’t mention it',
  ])
    assert.equal(
      parseComparison('DIFFER: Q? | GPT: Yes | DeepSeek: ' + said, ['GPT', 'DeepSeek']),
      undefined,
    )
  assert.ok(parseComparison('DIFFER: Q? | GPT: Yes | DeepSeek: No, not yet', ['GPT', 'DeepSeek']))
  for (const text of [
    '',
    'NONE',
    'DIFFER: Only one answers | GPT: Yes',
    'AGREE: Both say so | GPT, DeepSeek',
    'Here is a comparison.',
  ])
    assert.equal(parseComparison(text, ['GPT', 'DeepSeek']), undefined)
  const shared = parseComparison('- **DIFFER:** Q? | GPT, Mistral: Yes | DeepSeek: No', [
    'GPT',
    'DeepSeek',
    'Mistral',
  ])
  assert.deepEqual(
    shared.differ[0].views.map((v) => v.name),
    ['GPT', 'Mistral', 'DeepSeek'],
  )
  assert.equal(
    parseComparison(Array(9).fill('DIFFER: Q? | GPT: Yes | Mistral: No').join('\n'), ['GPT', 'Mistral'])
      .differ.length,
    3,
  )
})

const sse = (text) =>
  new Response(
    'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
  )
// The models list and saves use the real API; replies are stubbed.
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
    document: { addEventListener() {}, hidden: false },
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
    const { prompt, model } = sentBody(init)
    if (prompt.startsWith('Write a title')) return sse('Trip')
    if (!prompt.startsWith('Several AI models')) {
      // Asked first and done last, so the card must follow what is shown.
      if (model.includes('gpt')) await new Promise((r) => setTimeout(r, 60))
      return sse(long)
    }
    prompts.push(prompt)
    return answer()
  })
  return { store: new Store(await openWorkspace()), prompts }
}
const settled = async (check) => {
  for (let i = 0; i < 1000 && !check(); i++) await new Promise((r) => setTimeout(r, 10))
}

test('a Parallel round gets one card, and a failed comparison leaves the round alone', async (t) => {
  let ok = true
  const { store, prompts } = await workspace(t, () =>
    ok ? sse(lines) : Response.json({ error: 'x' }, { status: 429 }),
  )
  const s = store.session
  store.choose(['GPT', 'DeepSeek'])
  store.input('Suggest a trip for ten friends')
  store.send()
  await settled(() => s.messages.length === 3 && !store.run)
  assert.equal(s.messages.length, 3)
  assert.equal(prompts.length, 0, 'one after another, no card is made')
  store.input('/Parallel Plan a trip for ten friends')
  store.send()
  await settled(() => s.comparisons)
  const last = s.messages.at(-1)
  assert.equal(last.author, 'GPT')
  assert.deepEqual(Object.keys(s.comparisons), [last.id])
  assert.equal(s.comparisons[last.id].differ.length, 1)
  assert.equal(prompts.length, 1)
  ok = false
  store.input('/Parallel And the budget?')
  store.send()
  await settled(() => prompts.length === 2 && !store.comparing.size)
  assert.equal(Object.keys(s.comparisons).length, 1)
  assert.equal(s.messages.at(-1).error, undefined)
  await store.writer.flush()
})

test('Parallel and Handoff to one model are not sent, and say what is missing (#284)', async (t) => {
  const { store } = await workspace(t, () => sse(lines))
  const said = []
  store.toast = (text) => said.push(text)
  const s = store.session
  const held = (text, message, picker) => {
    const before = s.messages.length
    store.picker = null
    store.input(text)
    store.send()
    assert.equal(s.messages.length, before, text)
    assert.equal(s.input, text, 'the text stays')
    assert.equal(said.at(-1), message)
    assert.equal(store.picker, picker)
  }
  const answered = async (text) => {
    const before = s.messages.length
    store.input(text)
    store.send()
    await settled(() => s.messages.length > before + 1 && !store.run)
    return s.messages.slice(before + 1)
  }
  store.choose(['GPT'])
  held('/parallel Plan a trip', 'Parallel needs two or more models. Add another one.', '')
  held('/handoff Plan a trip', 'Handoff needs two or more models. Add another one.', '')
  assert.equal((await answered('/critique Plan a trip')).length, 1)
  // As the default it stops nothing, and one answer is not called independent.
  s.mode = 'Parallel'
  const [reply] = await answered('Plan a trip')
  assert.equal(reply.note, undefined)
  held('/handoff Go on', 'Handoff needs two or more models. Add another one.', '')
  // Another model picks up what GPT wrote.
  store.choose(['DeepSeek'])
  assert.equal((await answered('/handoff Go on')).length, 1)
  store.choose(['GPT', 'DeepSeek'])
  held('/parallel @GPT Plan a trip', 'Parallel needs two or more models. Mention another one, or @all.', null)
  const both = await answered('/parallel Plan a trip')
  assert.deepEqual(both.map((m) => m.note), ['Independent take', 'Independent take'])
  await store.writer.flush()
})

test('collaborators receive cards without losing their own', () => {
  const s = {
    members: [],
    versions: [],
    team: [],
    roles: {},
    comparisons: { b: { agree: [], differ: [] } },
  }
  const metadata = { comparisons: { a: { agree: [], differ: [] } } }
  applyShared(s, { metadata, messages: [], versions: [], members: [], role: 'owner', total: 0 })
  assert.deepEqual(Object.keys(s.comparisons), ['a', 'b'])
})

test('an editor can add a card to a shared session, and a malformed one is dropped', async () => {
  const db = await memoryDatabase()
  const card = { agree: [{ point: 'Same', names: ['GPT', 'Mistral'] }], differ: [] }
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Trip', comparisons: { a: card } },
    messages: [],
    versions: [],
  })
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  const env = { db, owner: 'bea', display: 'Bea', secret: 'x' }
  const save = (comparisons) =>
    api.request(
      '/api/shared/ada/s1/draft',
      { method: 'POST', headers: { 'X-Tandem': '1' }, body: JSON.stringify({ comparisons }) },
      env,
    )
  assert.equal((await save({ b: card })).status, 200)
  assert.equal((await save({ c: { agree: 'x' } })).status, 200)
  const { metadata } = await (await api.request('/api/shared/ada/s1', undefined, env)).json()
  assert.deepEqual(metadata.comparisons, { a: card, b: card })
})
