import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { BUDGET, buildPrompt } from '../core/prompt.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { writeRecord } from '../server/database.ts'
import { invite, join } from '../server/sharing.ts'
import { publicPage } from '../server/public.ts'
import { openWorkspace } from '../src/storage.ts'
import { Store } from '../src/store.ts'
import { summaryPrompt, unsummarised } from '../src/summary.ts'

const words = (n) => 'Porto in May works well for the group. '.repeat(Math.ceil(n / 39)).slice(0, n)
// Rounds of one message and one reply, the oldest first.
const chat = (rounds, length = 1000) =>
  Array.from({ length: rounds }, (_, i) => [
    { id: 'q' + i, author: 'You', text: 'Question ' + i + '. ' + words(length), time: i },
    { id: 'a' + i, author: 'GPT', text: 'Answer ' + i + '. ' + words(length), time: i, live: true },
  ]).flat()
const session = (messages, x = {}) => ({
  messages,
  versions: [],
  team: [{ handle: 'GPT', family: 'GPT', accountId: 'tandem', modelId: 'm' }],
  roles: {},
  mode: 'Co-create',
  lead: 'GPT',
  context: { brief: '', audience: '', constraints: '', format: 'Summary' },
  ...x,
})

test('only the older part of a long chat is summarised', () => {
  assert.deepEqual(unsummarised(session(chat(10))), [])
  const s = session(chat(30, 2000))
  const first = unsummarised(s)
  assert.equal(first[0].id, 'q0')
  assert.ok(first.length > 10 && !first.some((m) => ['q29', 'a29', 'a28'].includes(m.id)))
  // The next part starts where the summary ends.
  const next = unsummarised({ ...s, summary: { text: 'x', through: first.at(-1).id } })
  assert.ok(!next.length || !first.includes(next[0]))
  // Failed replies and answers nobody chose stay out.
  s.messages[1].error = 'x'
  s.messages.splice(3, 0, { ...s.messages[3], id: 'other' })
  const kept = unsummarised({ ...s, picks: { q1: 'a1' } }).map((m) => m.id)
  assert.ok(kept.includes('a1') && !kept.includes('other') && !kept.includes('a0'))
})

test('the summary replaces the messages it covers, and an outdated one is ignored', () => {
  const s = session(chat(30), { summary: { text: 'They chose Porto over Rome.', through: 'a19' } })
  const prompt = buildPrompt(s, s.team[0])
  assert.match(prompt, /Summary of the earlier conversation\nThey chose Porto over Rome\./)
  assert.doesNotMatch(prompt, /(Question|Answer) (0|10|19)\./)
  assert.match(prompt, /Question 20\.[\s\S]*Question 29\./)
  assert.ok(prompt.length < BUDGET / 2)
  const gone = buildPrompt({ ...s, summary: { text: 'Old summary', through: 'deleted' } }, s.team[0])
  assert.ok(!gone.includes('Old summary') && gone.includes('Question 5.'))
  // A draft written after those messages already holds them.
  const drafted = { ...s, versions: [{ text: 'Draft', at: 44, number: 1 }] }
  assert.doesNotMatch(buildPrompt(drafted, s.team[0], 'synthesis'), /Summary of the earlier/)
})

test('the request names no person and quotes no file', () => {
  const turn = {
    id: 'q',
    author: 'You',
    by: 'Bea Lund',
    text: 'See this',
    time: 1,
    attachments: [{ kind: 'file', id: 'f', name: 'plan.txt', text: 'secret body' }],
  }
  const prompt = summaryPrompt('', [turn])
  assert.match(prompt, /Person: See this\n\[Attached: plan\.txt\]/)
  assert.doesNotMatch(prompt, /Bea|secret body/)
})

const sse = (text) =>
  new Response(
    'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
  )
async function workspace(t, summary) {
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
  const asked = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path !== '/api/reply') return api.request(path, init, env)
    const { prompt } = sentBody(init)
    if (!prompt.startsWith('Keep a running summary')) return sse('A short reply.')
    asked.push(prompt)
    return summary()
  })
  return { store: new Store(await openWorkspace()), asked }
}
const settled = async (check) => {
  for (let i = 0; i < 1000 && !check(); i++) await new Promise((r) => setTimeout(r, 10))
}

test('a long chat gets a summary after the round, and a failed one changes nothing', async (t) => {
  let ok = false
  const text = 'The person wants a cheap week in Porto in May. GPT prefers May, and Rome was rejected.'
  const { store, asked } = await workspace(t, () =>
    ok ? sse(text) : Response.json({ error: 'x' }, { status: 429 }),
  )
  const s = store.session
  store.choose(['GPT'])
  s.messages.push(...chat(30, 2000))
  const send = async (message) => {
    store.input(message)
    store.send()
    const before = asked.length
    await settled(() => !store.run && s.messages.at(-1).author !== 'You' && asked.length > before)
    await new Promise((r) => setTimeout(r, 50))
  }
  await send('Go on')
  assert.equal(asked.length, 1)
  assert.equal(s.summary, undefined)
  ok = true
  await send('Go on')
  await settled(() => s.summary)
  assert.equal(s.summary.text, text)
  const at = s.messages.findIndex((m) => m.id === s.summary.through)
  assert.ok(at > 10 && at < 60)
  // Choosing another answer to a covered message starts the summary again.
  store.pick(s.messages[0], s.messages[1])
  assert.equal(s.summary, undefined)
  await store.writer.flush()
})

test('collaborators share one summary, and it never reaches a public page', async () => {
  const db = await memoryDatabase()
  await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Trip' },
    messages: [],
    versions: [],
  })
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  const env = { db, owner: 'bea', display: 'Bea', secret: 'x' }
  const read = async () =>
    (await (await api.request('/api/shared/ada/s1', undefined, env)).json()).metadata.summary
  const save = (summary) =>
    api.request(
      '/api/shared/ada/s1/draft',
      { method: 'POST', headers: { 'X-Tandem': '1' }, body: JSON.stringify({ summary }) },
      env,
    )
  const summary = { text: 'Hidden summary', through: 'a1' }
  assert.equal((await save(summary)).status, 200)
  assert.deepEqual(await read(), summary)
  assert.equal((await save({ text: 5 })).status, 200)
  assert.deepEqual(await read(), summary)
  assert.equal((await save(null)).status, 200)
  assert.equal(await read(), undefined)
  const page = publicPage({ title: 'Trip', summary }, chat(1), undefined, { id: 'ada', name: 'Ada' }, new Set())
  assert.ok(!JSON.stringify(page).includes('Hidden summary'))
})
