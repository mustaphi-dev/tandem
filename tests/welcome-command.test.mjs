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

async function load(t) {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  return (path) => vite.ssrLoadModule(path)
}

async function welcome(t, draft, messages = []) {
  fakeGlobals(t)
  const vite = await load(t)
  const { Welcome } = await vite('/src/components/Welcome.tsx')
  const { HomeDraft } = await vite('/src/home.ts')
  const home = new HomeDraft({ draft, begin() {} })
  home.session.messages.push(...messages)
  return renderToStaticMarkup(createElement(Welcome, { home, enter() {} }))
}
const textarea = (html) => html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)

test('the start screen has the workspace message box and no mode dropdown', async (t) => {
  const html = await welcome(t)
  assert.doesNotMatch(html, /Collaboration mode/)
  assert.doesNotMatch(html, /Co-create/)
  assert.doesNotMatch(html, /Start session/)
  for (const label of ['Add attachments', 'Select models for this session', 'Send message'])
    assert.match(html, new RegExp('aria-label="' + label + '"'))
  // Session files and links need an account, so a visitor gets no attachment menu.
  assert.match(html, /<button[^>]*aria-label="Add attachments"[^>]*>/)
  assert.doesNotMatch(html, /aria-haspopup="menu"/)
})

// AI Act Art 50(1): this line replaces a visible label on each reply.
test('the message box says models are AI', async (t) => {
  assert.match(await welcome(t), /<p class="ai-note">Models are AI and can make mistakes<\/p>/)
})

test('the AI line only fades once a conversation has started', async (t) => {
  const html = await welcome(t, undefined, [{ id: 'a', time: 1, author: 'You', text: 'Hello' }])
  assert.match(html, /<p class="ai-note" data-fades="">Models are AI and can make mistakes<\/p>/)
})

test('the start screen message box is wired as the command combobox', async (t) => {
  const box = textarea(await welcome(t))[0]
  assert.match(box, /role="combobox"/)
  assert.match(box, /aria-controls="mentions"/)
  assert.match(box, /aria-expanded="false"/)
})

test('a restored draft that carries a mode comes back as that slash command', async (t) => {
  const html = await welcome(t, { text: 'Plan a launch', mode: 'Parallel' })
  assert.equal(textarea(html)[1], '/Parallel Plan a launch')
})

test('a restored draft keeps its own slash, and a draft without a mode is unchanged', async (t) => {
  const own = await welcome(t, { text: '/critique the plan', mode: 'Parallel' })
  assert.equal(textarea(own)[1], '/critique the plan')
  const plain = await welcome(t, { text: 'Plan a launch' })
  assert.equal(textarea(plain)[1], 'Plan a launch')
})

test('the command list opens on / with every mode, as buttons that cannot submit the form', async (t) => {
  fakeGlobals(t)
  const { CommandList } = await (await load(t))('/src/components/Composer.tsx')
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
  const { insertCommand } = await (await load(t))('/src/components/Composer.tsx')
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
  store.begin = (_session, view) => modes.push(view.mode)
  // What the start screen's send button does once signed in (src/welcome.js begin: store.create).
  store.create(text)
  return modes
}

test('/critique idea starts the first message in Critique', async (t) => {
  assert.deepEqual(await started(t, '/critique idea'), ['Critique'])
})

test('an idea without a slash starts with the default mode from Settings', async (t) => {
  assert.deepEqual(await started(t, 'idea'), ['Handoff'])
})
