import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { pairedSession } from './example-fixture.mjs'
import { add, freshSession } from '../src/workspace.js'
import { runRound } from '../core/runner.ts'
import { complete, readStream, refreshAccount } from '../src/openrouter.ts'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

// Client part of ADR 0010 (#79). fetch is stubbed throughout; nothing reaches the network.
const page = (n) => ({ title: 'Page ' + n, url: 'https://example.com/' + n, snippet: 'About ' + n })
const data = (value) => 'data: ' + JSON.stringify(value) + '\n\n'
const say = (content) => data({ choices: [{ delta: { content } }] })
const sse = (...events) => new Response(events.join('') + 'data: [DONE]\n\n')
// What the server sends for a reply that searched twice, with one link repeated.
const searched = () =>
  sse(
    say('Let me check.'),
    data({ tandem: { search: 'trending ADEs' } }),
    data({ tandem: { sources: [page(1), page(2)] } }),
    data({ tandem: { search: 'Zed editor' } }),
    data({
      tandem: { sources: [page(2), page(3), { title: 'Bad', url: 'javascript:alert(1)', snippet: '' }] },
    }),
    say('\n\nCursor and Zed lead.\nTakeaway: try two.'),
  )

test('readStream passes on search and sources events in order with the text, and ignores unknown ones', async () => {
  const seen = []
  const body = sse(
    say('Let me check.'),
    data({ tandem: { search: 'trending ADEs' } }),
    data({ tandem: { sources: [page(1), { title: 'Plain', url: 'http://example.com/old', snippet: '' }] } }),
    data({ tandem: { usage: 12 } }),
    say(' Done.'),
  ).body
  for await (const text of readStream(body, (event) => seen.push(event))) seen.push(text)
  assert.deepEqual(seen, ['Let me check.', { search: 'trending ADEs' }, { sources: [page(1)] }, ' Done.'])
  // Without a listener the text still reads as before.
  assert.deepEqual(await Array.fromAsync(readStream(searched().body)), [
    'Let me check.',
    '\n\nCursor and Zed lead.\nTakeaway: try two.',
  ])
})

test('the runner shows the search until text arrives and keeps every link once on the reply', async () => {
  const s = pairedSession()
  s.team[0].accountId = 'home'
  add(s, 'You', 'What are the trending ADEs?')
  const steps = []
  const [turn] = await runRound(s, [s.team[0]], {
    signal: new AbortController().signal,
    live: ({ onEvent }) => readStream(searched().body, onEvent),
    onStep: (step) => steps.push(step),
  })
  const live = steps.filter((step) => !step.done)
  assert.deepEqual(
    live.map((step) => [step.text.length, step.searching ?? null, step.sources?.length ?? 0]),
    [
      [0, null, 0],
      [13, null, 0],
      [13, 'trending ADEs', 0],
      [13, 'trending ADEs', 2],
      [13, 'Zed editor', 2],
      [13, 'Zed editor', 3],
      [54, null, 3],
    ],
  )
  assert.equal(turn.text, 'Let me check.\n\nCursor and Zed lead.')
  assert.deepEqual(turn.sources, [page(1), page(2), page(3)])
})

test('a reply that fails after searching keeps its links with the error', async () => {
  const s = pairedSession()
  s.team[0].accountId = 'home'
  add(s, 'You', 'What are the trending ADEs?')
  const broken = sse(
    data({ tandem: { search: 'trending ADEs' } }),
    data({ tandem: { sources: [page(1)] } }),
    say('Cursor leads'),
    data({ error: { message: 'The model stopped unexpectedly.' } }),
  )
  const [turn] = await runRound(s, [s.team[0]], {
    signal: new AbortController().signal,
    live: ({ onEvent }) => readStream(broken.body, onEvent),
  })
  assert.equal(turn.error, 'Model stream interrupted.')
  assert.equal(turn.text, 'Cursor leads')
  assert.deepEqual(turn.sources, [page(1)])
})

test('a search shown before text is cleared by the text, even if links arrive later', async () => {
  const s = pairedSession()
  s.team[0].accountId = 'home'
  add(s, 'You', 'ADEs?')
  const steps = []
  await runRound(s, [s.team[0]], {
    signal: new AbortController().signal,
    live: ({ onEvent }) =>
      readStream(
        sse(data({ tandem: { search: 'ADEs' } }), say('Cursor'), data({ tandem: { sources: [page(1)] } }))
          .body,
        onEvent,
      ),
    onStep: (step) => !step.done && steps.push(step.searching ?? null),
  })
  assert.deepEqual(steps, [null, 'ADEs', null, null])
})

test('events after Stop are not shown', async () => {
  const s = pairedSession()
  s.team[0].accountId = 'home'
  add(s, 'You', 'ADEs?')
  const stop = new AbortController()
  const steps = []
  const result = await runRound(s, [s.team[0]], {
    signal: stop.signal,
    live: async function* ({ onEvent }) {
      onEvent({ search: 'ADEs' })
      stop.abort()
      onEvent({ sources: [page(1)] })
      yield 'late text'
    },
    onStep: (step) => steps.push(step),
  })
  assert.deepEqual(
    steps.map((step) => step.searching ?? null),
    [null, 'ADEs'],
  )
  assert.deepEqual(result, [undefined])
})

test('a reply that did not search has no sources field', async () => {
  const s = pairedSession()
  s.team[0].accountId = 'home'
  add(s, 'You', 'Rewrite this paragraph')
  const [turn] = await runRound(s, [s.team[0]], {
    signal: new AbortController().signal,
    live: ({ onEvent }) => readStream(sse(say('Done.')).body, onEvent),
  })
  assert.equal(turn.text, 'Done.')
  assert.equal('sources' in turn, false)
})

// A signed-in workspace on the in-memory server. Only /api/workspace and /api/reply are stubbed.
async function workspace(t, { records, reply = searched } = {}) {
  const runtime = { owner: 'test', display: 'Test', db: await memoryDatabase(), secret: '' }
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, hidden: false },
    // The tab was last on the first saved session.
    sessionStorage: { getItem: (key) => key === 'tandem.active' && records?.[0]?.id, setItem() {} },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const paths = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    paths.push(path)
    const body = init?.body ? sentBody(init) : undefined
    if (path === '/api/models' && body?.accountId === 'mine')
      return Response.json({ data: [{ id: 'google/gemini-pro' }] })
    if (path === '/api/workspace' && records) return Response.json({ display: 'Test', user: 'test', records })
    if (path === '/api/reply') return body.prompt.startsWith('Write a title') ? sse(say('ADEs')) : reply()
    return api.request(path, init, runtime)
  })
  return { store: new Store(await openWorkspace()), paths }
}
const included = {
  handle: 'DeepSeek',
  family: 'DeepSeek',
  accountId: 'tandem',
  modelId: 'deepseek/deepseek-v3.2',
}
async function send(store, text) {
  const s = store.session
  const user = { id: crypto.randomUUID(), time: Date.now(), author: 'You', text, request: text }
  const view = { ...s, team: [included], messages: [...s.messages, user], input: '' }
  await store.begin(s, view, user, [included])
  return s.messages.at(-1)
}

test('sending a message never calls /api/search, and the reply keeps its own links', async (t) => {
  const { store, paths } = await workspace(t)
  for (const text of ['What are the trending ADEs?', 'Compare them and cite sources with links']) {
    const reply = await send(store, text)
    assert.equal(reply.author, 'DeepSeek')
    assert.deepEqual(reply.sources, [page(1), page(2), page(3)])
    assert.equal(store.session.messages.at(-2).sources, undefined)
  }
  assert.ok(paths.includes('/api/reply'))
  assert.ok(!paths.some((path) => String(path).includes('search')), paths.join(' '))
  // The owner's saved record keeps each reply's links.
  await store.writer.flush()
  const saved = (await openWorkspace()).db.sessions.find((s) => s.id === store.session.id)
  assert.deepEqual(
    saved.messages.filter((m) => m.author === 'DeepSeek').map((m) => m.sources.length),
    [3, 3],
  )
  assert.equal(
    (
      await api.request(
        '/api/search',
        { method: 'POST', headers: { 'X-Tandem': '1' } },
        { owner: 'test', db: await memoryDatabase() },
      )
    ).status,
    404,
  )
})

test('only the included models’ stream may send search events; other accounts are passed through as text', async (t) => {
  await workspace(t)
  await refreshAccount('mine')
  const own = { handle: 'Mine', family: 'Gemini', accountId: 'mine', modelId: 'google/gemini-pro' }
  const call = async (agent) => {
    const seen = []
    const signal = new AbortController().signal
    for await (const text of complete({
      agent,
      kind: 'reply',
      prompt: 'x',
      signal,
      onEvent: (e) => seen.push(e),
    }))
      seen.push(text)
    return seen.filter((item) => typeof item !== 'string').length
  }
  assert.equal(await call(included), 4)
  assert.equal(await call(own), 0)
})

async function render(t, store) {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { Transcript } = await vite.ssrLoadModule('/src/components/Transcript.tsx')
  return renderToStaticMarkup(createElement(Transcript, { store }))
}
const links = (html) =>
  [...html.matchAll(/<a href="([^"]+)" target="_blank" rel="noreferrer noopener"/g)].map((m) => m[1])
const article = (html, id) => html.match(new RegExp('<article[^>]* id="turn-' + id + '".*?</article>'))[0]

test('an old session with web: true loads, and its replies still show the links on the person’s turn', async (t) => {
  const old = { ...freshSession(), id: 'old', title: 'Old search', web: true }
  const messages = [
    { id: 'u', author: 'You', text: 'cite sources', request: 'cite sources', time: 1, sources: [page(1)] },
    { id: 'r', author: 'GPT', family: 'GPT', text: 'Here.', time: 2 },
  ]
  const { id, messages: _, versions, ...metadata } = old
  const records = [{ id, revision: '1', metadata, messages, versions }]
  const { store } = await workspace(t, { records })
  assert.equal(store.session.id, 'old')
  assert.deepEqual(links(article(await render(t, store), 'r')), ['https://example.com/1'])
})

function viewOf(messages, steps = new Map()) {
  return {
    session: { messages, team: [], context: {}, roles: {}, versions: [] },
    db: { user: 'owner', name: 'Ada', timestamps: false },
    active: { steps },
    comparing: new Set(),
    watchStream: () => () => {},
  }
}

test('each reply shows its own links, only safe ones, and not the links of another reply', async (t) => {
  const html = await render(
    t,
    viewOf([
      { id: 'u', author: 'You', text: 'Compare', time: 1 },
      {
        id: 'a',
        author: 'GPT',
        family: 'GPT',
        text: 'A',
        time: 2,
        sources: [page(1), { title: 'x', url: 'javascript:alert(1)' }],
      },
      { id: 'b', author: 'Claude', family: 'Claude', text: 'B', time: 3, sources: [page(2)] },
      { id: 'c', author: 'Gemini', family: 'Gemini', text: 'C', time: 4 },
      {
        id: 'd',
        author: 'Mistral',
        family: 'Mistral',
        text: 'Half',
        error: 'Model stream interrupted.',
        time: 5,
        sources: [page(3)],
      },
    ]),
  )
  assert.deepEqual(links(article(html, 'a')), ['https://example.com/1'])
  assert.deepEqual(links(article(html, 'b')), ['https://example.com/2'])
  assert.deepEqual(links(article(html, 'c')), [])
  // A reply that failed part way still shows the links its partial text may use.
  assert.deepEqual(links(article(html, 'd')), ['https://example.com/3'])
  assert.doesNotMatch(html, /javascript:/)
})

test('the live bubble says what the model is searching for, then shows its links', async (t) => {
  const agent = { handle: 'DeepSeek', family: 'DeepSeek' }
  const messages = [{ id: 'u', author: 'You', text: 'ADEs?', time: 1 }]
  const searching = await render(
    t,
    viewOf(
      messages,
      new Map([
        [
          0,
          { agent, index: 0, text: 'Let me check.', searching: 'trending <b>ADEs</b>', sources: [page(1)] },
        ],
      ]),
    ),
  )
  assert.match(
    searching,
    /<span class="live-badge truncate">Live<span role="status"> · Searching: trending &lt;b&gt;ADEs&lt;\/b&gt;<\/span>/,
  )
  assert.deepEqual(links(searching), ['https://example.com/1'])
  const writing = await render(
    t,
    viewOf(messages, new Map([[0, { agent, index: 0, text: 'Cursor', sources: [page(1)] }]])),
  )
  assert.match(writing, /<span class="typing" role="status" aria-label="Writing"><i><\/i>/)
  assert.doesNotMatch(writing, /Searching/)
  assert.deepEqual(links(writing), ['https://example.com/1'])
})
