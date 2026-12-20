import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { commandChoices, commandRange } from '../src/workspace.js'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

// The start screen uses the composer's slash commands instead of a mode dropdown (#101).

function fakeGlobals(t, extra = {}) {
  const fake = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    localStorage: { getItem: () => null, setItem() {} },
    ...extra,
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
}

async function load(t, path) {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  return vite.ssrLoadModule(path)
}

async function welcome(t, props = {}) {
  fakeGlobals(t)
  const { Welcome } = await load(t, '/src/components/Welcome.tsx')
  return renderToStaticMarkup(
    createElement(Welcome, { signedOut: true, enter() {}, start() {}, ...props }),
  )
}
const textarea = (html) => html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)

test('the start screen renders no mode dropdown', async (t) => {
  const html = await welcome(t)
  assert.doesNotMatch(html, /Collaboration mode/)
  assert.doesNotMatch(html, /aria-haspopup/)
  assert.doesNotMatch(html, /Co-create/)
  assert.match(html, /Start session/)
})

test('the idea box tells people to type / and is wired as the command combobox', async (t) => {
  const html = await welcome(t)
  const box = textarea(html)[0]
  assert.match(box, /role="combobox"/)
  assert.match(box, /aria-controls="mentions"/)
  assert.match(box, /aria-expanded="false"/)
  const described = box.match(/aria-describedby="([^"]+)"/)?.[1]
  assert.ok(described, 'the idea box has a description')
  assert.match(html, new RegExp('id="' + described + '"[^>]*>Type / to choose how models work together<'))
})

test('a restored draft that carries a mode comes back as that slash command', async (t) => {
  const html = await welcome(t, { draft: { text: 'Plan a launch', mode: 'Parallel' } })
  assert.equal(textarea(html)[1], '/Parallel Plan a launch')
})

test('a restored draft keeps its own slash, and a draft without a mode is unchanged', async (t) => {
  const own = await welcome(t, { draft: { text: '/critique the plan', mode: 'Parallel' } })
  assert.equal(textarea(own)[1], '/critique the plan')
  const plain = await welcome(t, { draft: { text: 'Plan a launch' } })
  assert.equal(textarea(plain)[1], 'Plan a launch')
})

test('the command list opens on / with every mode, as buttons that cannot submit the form', async (t) => {
  fakeGlobals(t)
  const { CommandList } = await load(t, '/src/components/Composer.tsx')
  const slash = commandRange('/', 1)
  assert.ok(slash, 'a lone slash opens the list')
  const html = renderToStaticMarkup(
    createElement(CommandList, { items: commandChoices(slash.query), index: 0, choose() {} }),
  )
  assert.match(html, /role="listbox"/)
  const options = html.match(/<button[^>]*role="option"[^>]*>/g)
  assert.equal(options.length, 4)
  for (const option of options) assert.match(option, /type="button"/)
  assert.match(options[0], /aria-selected="true"/)
  assert.deepEqual(
    [...html.matchAll(/<strong>\/([^<]+)<\/strong>/g)].map((m) => m[1]),
    ['Co-create', 'Parallel', 'Critique', 'Handoff'],
  )
})

test('choosing a command replaces what was typed after the slash and puts the caret after it', async (t) => {
  fakeGlobals(t)
  const { insertCommand } = await load(t, '/src/components/Composer.tsx')
  assert.deepEqual(insertCommand('/cr', commandRange('/cr', 3), 'Critique'), {
    value: '/Critique ',
    caret: 10,
  })
  assert.deepEqual(insertCommand('/pa   the plan', commandRange('/pa   the plan', 3), 'Parallel'), {
    value: '/Parallel the plan',
    caret: 10,
  })
})

async function started(t, text) {
  const runtime = { owner: 'test', display: 'Test', db: await memoryDatabase(), secret: '' }
  const tab = new Map()
  fakeGlobals(t, {
    requestAnimationFrame: () => 1,
    addEventListener() {},
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
    document: { addEventListener() {}, getElementById: () => null },
    sessionStorage: { getItem: (key) => tab.get(key), setItem: (key, id) => tab.set(key, id) },
  })
  t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, runtime))
  const store = new Store(await openWorkspace())
  // Choose a default in Settings, as a person would, so it is not the built-in Co-create.
  await store.preferences({ defaults: { ...store.db.defaults, mode: 'Handoff' } })
  const modes = []
  store.confirm = (view) => modes.push(view.mode)
  // What the start screen's "Start session" does once signed in (src/main.tsx begin: store.create).
  store.create(text)
  return modes
}

test('/critique idea starts the first message in Critique', async (t) => {
  assert.deepEqual(await started(t, '/critique idea'), ['Critique'])
})

test('an idea without a slash starts with the default mode from Settings', async (t) => {
  assert.deepEqual(await started(t, 'idea'), ['Handoff'])
})
