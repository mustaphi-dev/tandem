import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { titleFrom } from '../src/workspace.js'
import { refreshAccount } from '../src/openrouter.ts'
import { cleanTitle, suggestTitle, titlePrompt } from '../src/title.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

const question = 'what are the most trending ADEs out there for developers?'
const included = {
  handle: 'DeepSeek',
  family: 'DeepSeek',
  accountId: 'tandem',
  modelId: 'deepseek/deepseek-v3.2',
}
const own = { handle: 'Mine', family: 'Gemini', accountId: 'mine', modelId: 'google/gemini-pro' }
const sse = (...pieces) =>
  new Response(
    pieces
      .map((text) => 'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\n')
      .join('') + 'data: [DONE]\n\n',
  )
const isTitleCall = (body) => body?.prompt?.startsWith('Write a title')
// Lets a test hold the title reply until it has renamed or deleted the session.
function deferred() {
  let resolve
  const promise = new Promise((r) => (resolve = r))
  return { promise, resolve }
}
// Waits for what the test expects. With nothing to wait for, long enough for a request to have left.
const settle = async (done) => {
  for (let i = 0; i < (done ? 1000 : 20) && !done?.(); i++) await new Promise((r) => setTimeout(r, 5))
}

// A signed-in workspace backed by the in-memory server. Replies and title calls are stubbed.
async function workspace(t, { title = () => sse('Trending agentic dev environments'), models } = {}) {
  const runtime = { owner: 'test', display: 'Test', db: await memoryDatabase(), secret: '' }
  const tab = new Map()
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    cancelAnimationFrame() {},
    document: { addEventListener() {}, hidden: false },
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
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    const body = init?.body ? sentBody(init) : undefined
    if (path === '/api/models' && body.accountId === 'mine')
      return Response.json({ data: [{ id: own.modelId }] })
    if (path === '/api/models' && models) return Response.json({ data: models })
    if (path === '/api/reply') {
      calls.push(body)
      return isTitleCall(body)
        ? title(body, init)
        : sse('Cursor, Windsurf and Zed lead. ', 'Takeaway: try two.')
    }
    return api.request(path, init, runtime)
  })
  const store = new Store(await openWorkspace())
  await refreshAccount('mine')
  store.db.library.team.push(own)
  return { store, calls, titles: () => calls.filter(isTitleCall) }
}
function firstMessage(store, agent = included, text = question) {
  const agents = [agent].flat()
  const s = store.session
  const user = {
    id: crypto.randomUUID(),
    time: Date.now(),
    author: 'You',
    text,
    request: text,
    recipients: agents.map((a) => a.handle),
  }
  const view = { ...s, team: agents, messages: [...s.messages, user], input: '' }
  return { s, round: store.begin(s, view, user, agents) }
}

test('cleanTitle keeps one short plain-text line', () => {
  assert.equal(cleanTitle('"Trending agentic dev environments"'), 'Trending agentic dev environments')
  assert.equal(cleanTitle('“Trending ADEs”'), 'Trending ADEs')
  assert.equal(cleanTitle("'Developer's toolkit'"), "Developer's toolkit")
  assert.equal(cleanTitle('Title: Trending ADEs.'), 'Trending ADEs')
  assert.equal(cleanTitle('**Title:** Trending ADEs'), 'Trending ADEs')
  assert.equal(cleanTitle('## *Trending* `ADEs`'), 'Trending ADEs')
  assert.equal(cleanTitle('[Trending ADEs](https://example.test/x)'), 'Trending ADEs')
  assert.equal(cleanTitle('\n\nTrending ADEs\nHere is why I chose this title.'), 'Trending ADEs')
  // HTML-like tags are dropped whole, so only the plain text around them is left.
  assert.equal(cleanTitle('<img src=x onerror=alert(1)>ADE trends'), 'ADE trends')
  assert.equal(cleanTitle('<script>alert(1)</script>'), 'alert(1)')
  assert.equal(cleanTitle('[Click here](javascript:alert(1)) now'), 'Click here now')
  assert.equal(cleanTitle('```\nTrending ADEs\n```'), 'Trending ADEs')
  assert.equal(cleanTitle('```text\nTrending ADEs\n```'), 'Trending ADEs')
  assert.equal(cleanTitle('Trending\tADEs'), 'Trending ADEs')
  assert.equal(cleanTitle('one two three four five six seven eight'), 'one two three four five six')
  const long = cleanTitle('Internationalisation considerations for multilingual documentation platforms')
  assert.ok(long.length <= 60, long)
  assert.equal(long, 'Internationalisation considerations for multilingual')
  assert.equal(cleanTitle('A'.repeat(90)).length, 60)
  assert.equal(cleanTitle('Tendances des ADE pour développeurs'), 'Tendances des ADE pour développeurs')
  for (const empty of ['', '   ', '""', '\n\n', '***', '...', 'Title:', null, undefined])
    assert.equal(cleanTitle(empty), '', JSON.stringify(empty))
})

test('cleanTitle removes control and format characters', () => {
  assert.equal(cleanTitle('Invoice \u202Egpj.exe\u202C review'), 'Invoice gpj.exe review')
  assert.equal(cleanTitle('Tr\u200Bend\u200Ding A\u2060DEs\uFEFF'), 'Trending ADEs')
  assert.equal(cleanTitle('\u2066Trending\u2069 ADEs\u0007'), 'Trending ADEs')
})

test('cleanTitle never splits an emoji at the 60-character cut', () => {
  const rocket = cleanTitle('a'.repeat(59) + '🚀🚀')
  assert.ok(rocket.isWellFormed())
  assert.equal(rocket, 'a'.repeat(59) + '🚀')
  assert.equal(cleanTitle('a'.repeat(59) + '🇬🇧🇬🇧'), 'a'.repeat(59) + '🇬🇧')
})

test('cleanTitle caps the length of text made of stacked combining marks', () => {
  // Each grapheme here is longer than the cap, so nothing is left and the fallback stays.
  assert.equal(cleanTitle(('Z' + '\u0351'.repeat(500)).repeat(10)), '')
  assert.equal(
    cleanTitle(
      Array(6)
        .fill('Z' + '\u0351'.repeat(300))
        .join(' '),
    ),
    '',
  )
  const short = cleanTitle(('Z' + '\u0351'.repeat(100)).repeat(3))
  assert.ok(short.length <= 120 && short.isWellFormed(), String(short.length))
  assert.equal(short, 'Z' + '\u0351'.repeat(100))
  assert.equal(cleanTitle('Cafe\u0301 notes'), 'Cafe\u0301 notes')
})

test('cleanTitle skips a reasoning block before the title', () => {
  assert.equal(cleanTitle('<think>\nThe user wants a title.\n</think>\nTrending ADEs'), 'Trending ADEs')
  assert.equal(cleanTitle('<think>short</think>Trending ADEs'), 'Trending ADEs')
  assert.equal(
    cleanTitle('<thinking>\nhmm\n\nstill thinking\n</thinking>\n\n"Trending ADEs"'),
    'Trending ADEs',
  )
  assert.equal(cleanTitle('<think>\nnever closed, cut off by the limit'), '')
})

test('the title prompt carries the request and only the start of the reply', () => {
  const prompt = titlePrompt(question, 'x'.repeat(5000))
  assert.ok(prompt.includes(question))
  assert.ok(prompt.includes('2 to 6 words'))
  assert.ok(prompt.includes('language of the request'))
  assert.equal(prompt.match(/x{2,}/)[0].length, 1000)
})

test('a new session gets the model title after its first reply and is saved', async (t) => {
  const reply = deferred()
  const { store, titles } = await workspace(t, { title: () => reply.promise })
  const { s, round } = firstMessage(store)
  assert.equal(s.title, titleFrom(question))
  await round
  // The reply's own save is written first, so only the title's save can store the new title.
  await store.writer.flush()
  reply.resolve(sse('Trending agentic dev environments'))
  await settle(() => s.title.startsWith('Trending'))
  assert.equal(titles().length, 1)
  assert.equal(s.title, 'Trending agentic dev environments')
  await store.writer.flush()
  const reloaded = new Store(await openWorkspace())
  assert.equal(reloaded.db.sessions.find((x) => x.id === s.id).title, 'Trending agentic dev environments')
})

test('a rename made while the title call runs is kept', async (t) => {
  const reply = deferred()
  const { store, titles } = await workspace(t, { title: () => reply.promise })
  const { s, round } = firstMessage(store)
  await round
  await settle(() => titles().length)
  assert.equal(titles().length, 1)
  s.title = 'My ADE notes'
  store.save(s)
  reply.resolve(sse('Trending agentic dev environments'))
  await settle()
  assert.equal(s.title, 'My ADE notes')
})

test('a deleted session is not saved again by a late title', async (t) => {
  const reply = deferred()
  const { store } = await workspace(t, { title: () => reply.promise })
  const { s, round } = firstMessage(store)
  await round
  store.deleteSession(s)
  const saved = t.mock.method(store.writer, 'session')
  reply.resolve(sse('Trending agentic dev environments'))
  await settle()
  assert.equal(saved.mock.callCount(), 0)
})

test('a failed or empty title call keeps the word-trimmed title', async (t) => {
  for (const title of [
    () => Response.json({ error: 'You’ve used today’s included model allowance.' }, { status: 429 }),
    () => Response.json({ error: 'Sign in to OpenRouter again.' }, { status: 401 }),
    () => Promise.reject(new TypeError('Failed to fetch')),
    () => new Response('data: {"error":{"message":"boom"}}\n\n'),
    () => sse('""', '\n'),
  ]) {
    await t.test(String(title), async (t) => {
      const { store, titles } = await workspace(t, { title })
      const { s, round } = firstMessage(store)
      await round
      await settle(() => titles().length)
      await settle()
      assert.equal(titles().length, 1)
      assert.equal(s.title, titleFrom(question))
    })
  }
})

test('a title call that does not answer in time gives no title', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    // On a busy machine the time is up before this is called. A real fetch then refuses at once.
    init.signal.throwIfAborted()
    return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)))
  })
  assert.equal(await suggestTitle(included, question, 'reply', 5), '')
})

test('a first reply from the user’s own account is titled by an included model, not billed to them', async (t) => {
  const { store, titles } = await workspace(t)
  const { round } = firstMessage(store, own)
  await round
  await settle(() => titles().length)
  assert.deepEqual(
    titles().map(({ accountId, model }) => ({ accountId, model })),
    [{ accountId: 'tandem', model: 'amazon/nova-2-lite' }],
  )
})

test('an included reply is titled by Nova 2 Lite, or by the model that replied when Nova is off', async (t) => {
  await t.test('Nova enabled', async (t) => {
    const { store, titles } = await workspace(t, {
      models: [{ id: 'deepseek/deepseek-v3.2' }, { id: 'amazon/nova-2-lite' }],
    })
    await firstMessage(store).round
    await settle(() => titles().length)
    assert.deepEqual(
      titles().map(({ accountId, model }) => ({ accountId, model })),
      [{ accountId: 'tandem', model: 'amazon/nova-2-lite' }],
    )
  })
  await t.test('Nova not included', async (t) => {
    const { store, titles } = await workspace(t, { models: [{ id: 'deepseek/deepseek-v3.2' }] })
    await firstMessage(store).round
    await settle(() => titles().length)
    assert.deepEqual(
      titles().map(({ accountId, model }) => ({ accountId, model })),
      [{ accountId: 'tandem', model: 'deepseek/deepseek-v3.2' }],
    )
  })
})

test('a guest session makes no title call', async (t) => {
  const { store, titles } = await workspace(t)
  store.session.guest = { owner: 'ada', name: 'Ada', role: 'edit' }
  await firstMessage(store).round
  await settle()
  assert.equal(titles().length, 0)
})

test('a session is titled once: two replies in the first round and a second round make one call', async (t) => {
  const { store, titles, calls } = await workspace(t)
  const { s, round } = firstMessage(store, [included, own])
  await round
  await settle(() => s.title.startsWith('Trending'))
  await firstMessage(store, included, 'and which are free?').round
  await settle()
  assert.equal(calls.length - titles().length, 3)
  assert.equal(titles().length, 1)
  assert.equal(s.title, 'Trending agentic dev environments')
})
