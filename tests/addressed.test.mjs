import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { maySynthesize, parseKind, parseReading, readPrompt } from '../src/addressed.ts'
import { cases, unseen } from './addressed-cases.mjs'
import { formatOf } from '../core/files.ts'
import { buildPrompt } from '../core/prompt.ts'
import { Markdown } from '../src/components/Markdown.ts'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

const names = ['Gemini', 'Claude']
const said = (asked, mentioned, synthesis = 'no') =>
  `ASKED: ${asked}\nMENTIONED: ${mentioned}\nSYNTHESIS: ${synthesis}`

test('a reading can only choose between the models named in the message', () => {
  assert.deepEqual(parseReading(said('Gemini', 'Claude', 'yes'), names), {
    asked: ['Gemini'],
    synthesis: true,
  })
  assert.deepEqual(parseReading(said('@claude, GEMINI', 'none'), names).asked, ['Claude', 'Gemini'])
  assert.deepEqual(parseReading('**ASKED:** Gemini\n**MENTIONED:** Claude', names).asked, ['Gemini'])
  // Someone else is dropped, and a name it left out is still asked.
  assert.deepEqual(parseReading(said('Grok, Gemini', 'Claude'), names).asked, ['Gemini'])
  assert.deepEqual(parseReading(said('Gemini', 'none'), names).asked, ['Gemini', 'Claude'])
  assert.deepEqual(parseReading(said('Grok', 'none'), names).asked, names)
  // Nobody clearly asked: everyone named answers, and the rest of the reading still counts.
  assert.deepEqual(parseReading(said('none', 'Gemini, Claude', 'yes'), names), {
    asked: names,
    synthesis: true,
  })
  for (const text of ['', 'I think Gemini.', '<think>ASKED: Gemini'])
    assert.equal(parseReading(text, names), undefined)
})
test('the messages used to choose the reader hold the names they expect', () => {
  for (const [text, asked] of [...cases, ...unseen])
    for (const name of asked) assert.ok(text.includes('@' + name), text)
  assert.ok(readPrompt('x'.repeat(9000), names).length < 4500)
})
test('in a reply, only a model in the chat is marked', () => {
  const html = (names) =>
    renderToStaticMarkup(createElement(Markdown, { text: 'Ask @Grok or @Gemini', names }))
  assert.equal(html('all\nGemini').match(/class="ping"/g).length, 1)
  assert.match(html('all\nGemini'), /Ask @Grok or <span class="ping">@Gemini/)
  assert.equal(html().match(/class="ping"/g).length, 2)
})

const sse = (text) =>
  new Response(
    'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
  )
async function workspace(t, reading, reply = () => 'Done.', rest = () => 'something', kind = () => 'none') {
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
  const calls = { read: [], reply: [], synthesis: [] }
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path !== '/api/reply' && path !== '/api/synthesis') return api.request(path, init, env)
    const { prompt } = sentBody(init)
    if (path === '/api/synthesis') return (calls.synthesis.push(prompt), sse('# Draft\n\nWritten ' + calls.synthesis.length + ' times.'))
    if (prompt.startsWith('Write a title')) return sse('Links')
    if (prompt.includes('PICTURES: numbers, new or none')) return sse('PICTURES: none')
    if (prompt.includes('Reply with what is left, or NOTHING')) return sse(rest(prompt))
    if (prompt.includes('Reply with the name or none')) return sse(kind(prompt))
    if (prompt.startsWith('A person wrote the message below'))
      return (
        calls.read.push(prompt),
        reading ? sse(typeof reading === 'function' ? reading() : reading) : Response.json({ error: 'Busy' }, { status: 503 })
      )
    calls.reply.push(prompt)
    return sse(reply(calls.reply.length))
  })
  const store = new Store(await openWorkspace())
  store.choose(['GPT', 'DeepSeek', 'Mistral'])
  const say = async (text) => {
    store.input(text)
    store.send()
    await idle()
  }
  const idle = async () => {
    for (let i = 0, quiet = 0; i < 300 && quiet < 5; i++) {
      quiet = store.run ? 0 : quiet + 1
      await new Promise((r) => setTimeout(r, 4))
    }
  }
  return { store, calls, say, idle }
}
const authors = (store) => store.session.messages.map((m) => m.author)

test('a model that is only mentioned stays quiet, its words go with the question, and it can be asked', async (t) => {
  const { store, calls, say, idle } = await workspace(t, said('GPT', 'DeepSeek'), (n) =>
    n === 1 ? 'Here is https://example.com/a' : n === 2 ? 'As @DeepSeek said.' : 'My turn.',
  )
  await say('@DeepSeek find links')
  assert.equal(calls.read.length, 0, 'one name needs no reading')
  await say('@GPT use the links from @DeepSeek')
  assert.deepEqual(authors(store), ['You', 'DeepSeek', 'You', 'GPT'])
  const asked = store.session.messages[2]
  assert.deepEqual([asked.recipients, asked.mentioned], [['GPT'], ['DeepSeek']])
  assert.match(calls.reply[1], /About DeepSeek\n[^]*https:\/\/example\.com\/a[^]*Check who wrote it/)
  store.askToo(asked, 'DeepSeek')
  await idle()
  assert.equal(authors(store).at(-1), 'DeepSeek')
  await store.writer.flush()
  const saved = (await openWorkspace()).db.sessions[0].messages
  assert.deepEqual(saved.find((m) => m.id === asked.id).mentioned, ['DeepSeek'])
})
test('everyone named replies when the reading fails', async (t) => {
  const { store, say } = await workspace(t, '')
  await say('@GPT use the links from @DeepSeek')
  assert.deepEqual(authors(store), ['You', 'GPT', 'DeepSeek'])
  assert.equal(store.session.messages[0].mentioned, undefined)
})
test('a model writes the synthesis once when the message asks, and its signal is not shown', async (t) => {
  const { store, calls, say, idle } = await workspace(
    t,
    said('GPT', 'DeepSeek', 'yes'),
    () => 'I’ll add the links. Synthesis: write.',
  )
  await say('@GPT put the links from @DeepSeek in the synthesis')
  assert.equal(store.session.messages[1].text, 'I’ll add the links.')
  assert.equal(calls.synthesis.length, 1)
  assert.match(calls.synthesis[0], /What the person asked for[^]*put the links/)
  assert.equal(store.session.versions.length, 1)
  assert.equal(store.right, true)
  store.redo(store.session.messages[1])
  await idle()
  assert.equal(calls.synthesis.length, 1, 'trying the reply again does not write again')
  // A second request changes an existing synthesis, so it waits for approval.
  await say('@GPT add more from @DeepSeek to the synthesis')
  assert.equal(calls.synthesis.length, 2)
  assert.equal(store.session.versions.length, 1)
  assert.match(store.session.proposal.text, /Written 2 times/)
})
test('the format named in a message is used for the synthesis, and only for that (#286)', async (t) => {
  assert.equal(parseKind('**action plan**'), 'Action plan')
  // Any other kind keeps the person's name for it (#290). A sentence is not a name.
  assert.equal(parseKind('“blog post”'), 'Blog post')
  for (const other of ['none', 'None.', 'Custom', '', 'the person did not say which kind of document they want'])
    assert.equal(parseKind(other), '', other)
  let form = 'Outline'
  const { store, calls, say } = await workspace(
    t,
    () => said('GPT', 'none', form === 'Decision memo' ? 'no' : 'yes'),
    () => 'I’ll write it.\nSynthesis: write',
    undefined,
    () => form,
  )
  store.choose(['GPT'])
  await say('create a syntheisis outline of these')
  assert.equal(store.session.context.format, 'Outline')
  assert.match(calls.synthesis[0], /Write it as “Outline”/)
  assert.equal(formatOf(store.session.versions[0]), 'Outline')
  form = 'none'
  await say('update the synthesis')
  assert.equal(store.session.context.format, 'Outline', 'without a format the menu keeps its own')
  // Nothing is written over changes that still wait for a review.
  store.session.proposal = undefined
  form = 'Blog post'
  await say('make the synthesis a blog post')
  assert.equal(store.session.context.format, 'Blog post')
  assert.match(calls.synthesis.at(-1), /now wants “Blog post”[^]*Write the finished thing itself/)
  form = 'Decision memo'
  await say('would a decision memo be better?')
  assert.equal(store.session.context.format, 'Blog post')
  await store.writer.flush()
})
test('when the synthesis is all they ask for, one model only says so, and then writes it (#286)', async (t) => {
  const { store, calls, say, idle } = await workspace(
    t,
    () => said('GPT', 'none', 'yes'),
    () => 'I’ll outline each skill with its link.',
    (prompt) => (prompt.includes('Which is best?') ? 'Which is best?' : 'NOTHING'),
    () => 'Outline',
  )
  await say('create a syntheisis outline with their links')
  assert.deepEqual(authors(store), ['You', 'GPT'], 'three models are on, one replies')
  assert.match(calls.reply[0], /one short sentence[^]*syntheisis outline/)
  assert.ok(calls.reply[0].length < 700, 'the conversation is not in it, so the document cannot be written')
  assert.equal(store.session.messages[1].text, 'I’ll outline each skill with its link.')
  assert.match(calls.synthesis[0], /asked for this document[^]*with their links/)
  assert.equal(store.session.context.format, 'Outline')
  store.redo(store.session.messages[1])
  await idle()
  assert.ok(calls.reply[1].length < 700, 'trying again stays short')
  // With a question as well, everyone answers it.
  await say('Which is best? Then update the synthesis')
  assert.equal(calls.reply.length, 5)
  assert.ok(calls.reply[2].length > 2000)
  await store.writer.flush()
})
test('a model of the session writes the synthesis, also when GPT is not in it (#304)', async (t) => {
  const { store, say } = await workspace(
    t,
    () => said('Mistral', 'none', 'yes'),
    () => 'I’ll write it.',
    () => 'NOTHING',
  )
  store.choose(['Mistral', 'DeepSeek'])
  const [first] = store.session.team
  assert.notEqual(first.handle, 'GPT')
  await say('write the synthesis')
  assert.deepEqual(authors(store), ['You', first.handle])
  assert.equal(store.session.versions[0].tag, 'Synthesis · ' + first.handle)
  await store.writer.flush()
})
test('only a message that may be about the synthesis is read before the reply', () => {
  for (const text of ['write the synthesis', 'syntheisis pls', 'Crée la synthèse', 'escribe la síntesis', 'обнови синтез'])
    assert.ok(maySynthesize(text), text)
  for (const text of ['hello', 'summarise this', 'plan a trip since it is sunny']) assert.equal(maySynthesize(text), false, text)
})
test('a model cannot start the synthesis by itself', async (t) => {
  const { store, calls, say } = await workspace(
    t,
    said('GPT', 'none', 'no'),
    () => 'Sure.\nSynthesis: write',
  )
  await say('@GPT what is the synthesis?')
  assert.equal(calls.read.length, 1)
  assert.equal(calls.synthesis.length, 0)
  assert.equal(store.session.versions.length, 0)
})
test('the prompt says what the synthesis is, and offers it only when that is still open', () => {
  const agent = { handle: 'GPT', family: 'GPT' }
  const session = (x) => ({
    id: 's',
    title: 'T',
    team: [agent],
    roles: {},
    context: { brief: '', audience: '', deliverable: '', constraints: '', files: [] },
    messages: [{ id: 'q', author: 'You', text: 'Hi', time: 1, ...x }],
    versions: [],
    target: 'all',
    mode: 'Co-create',
  })
  assert.match(buildPrompt(session(), agent), /not the website Synthesia[^]*Synthesis: write/)
  assert.doesNotMatch(buildPrompt(session({ synthesis: false }), agent), /Synthesis: write/)
})
