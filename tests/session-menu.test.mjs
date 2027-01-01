import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { add, freshSession } from '../src/workspace.js'
import { sessionMarkdown } from '../src/session.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

async function workspace(t) {
  const runtime = { owner: 'test', display: 'Test', db: await memoryDatabase(), secret: '' }
  const tab = new Map()
  const fake = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    requestAnimationFrame: () => 1,
    location: { hash: '', origin: 'http://localhost' },
    history: { pushState() {} },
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
  t.mock.method(globalThis, 'fetch', (path, init) => api.request(path, init, runtime))
  return async () => new Store(await openWorkspace())
}

test('a viewer or an invited editor cannot restore a synthesis version', async (t) => {
  const load = await workspace(t)
  const store = await load()
  const s = store.session
  s.versions = [
    { number: 1, tag: 'Draft', text: 'First', time: 1, at: 0, context: '{}' },
    { number: 2, tag: 'Draft', text: 'Second', time: 2, at: 0, context: '{}' },
  ]
  store.restore(s.versions[0])
  assert.equal(s.versions.at(-1)?.tag, 'Restored v1')
  const kept = s.versions.length
  s.guest = { owner: 'ada', name: 'Ada', role: 'edit' }
  store.restore(s.versions[0])
  s.guest.role = 'view'
  store.restore(s.versions[0])
  assert.equal(s.versions.length, kept)
  assert.match(store.notice, /Only the owner/)
  delete s.guest
  s.proposal = { ...s.versions[0], text: 'Pending review' }
  store.restore(s.versions[0])
  s.proposal = undefined
  s.workingDraft = 'Still editing'
  store.restore(s.versions[0])
  assert.equal(s.versions.length, kept)
  assert.match(store.notice, /Finish the open draft/)
  // Its waiting save must not land in the next test's workspace.
  await store.writer.flush()
})

test('renaming and removing another session leave the active chat selected across reloads', async (t) => {
  const load = await workspace(t)
  const store = await load()
  const first = store.session
  first.title = 'First'
  store.save(first)
  await store.writer.flush()
  const second = freshSession()
  store.db.sessions.push(second)
  second.title = 'Renamed'
  store.save(second)
  await store.writer.flush()
  const restored = await load()
  assert.equal(restored.session.id, first.id)
  const renamed = restored.db.sessions.find((s) => s.id === second.id)
  assert.equal(renamed.title, 'Renamed')
  restored.runs.set(second.id, { id: second.id })
  restored.deleteSession(renamed)
  assert.equal(restored.history.length, 2)
  restored.runs.delete(second.id)
  restored.deleteSession(renamed)
  await restored.writer.flush()
  assert.equal(restored.session.id, first.id)
  assert.deepEqual(
    (await load()).history.map((s) => s.title),
    ['First'],
  )
})

test('deleting the session on screen opens an empty one, never a pinned or older chat', async (t) => {
  const store = await (await workspace(t))()
  const [pinned, open, other] = ['Pinned', 'Open', 'Other'].map((title) => {
    const s = freshSession()
    s.title = title
    add(s, 'You', 'Hello')
    store.db.sessions.push(s)
    store.save(s)
    return s
  })
  pinned.pinned = true
  store.use(open)
  store.deleteSession(other)
  assert.equal(store.session, open, 'deleting another one changes nothing on screen')
  for (const s of [open, pinned]) {
    store.use(s)
    store.deleteSession(s)
    assert.equal(store.session.messages.length, 0)
    assert.equal(store.db.sessions.filter((item) => !item.messages.length).length, 1, 'one empty session')
  }
  await store.writer.flush()
})

test('removing the last session in Settings preserves the page and creates a clean session', async (t) => {
  const store = await (await workspace(t))()
  store.page = 'settings'
  const id = store.session.id
  store.deleteSession(store.session)
  await store.writer.flush()
  assert.equal(store.page, 'settings')
  assert.notEqual(store.session.id, id)
  assert.equal(store.history.length, 0)
})

test('Markdown export keeps the targeted brief, speaker attribution and draft section', () => {
  const s = freshSession()
  s.title = 'Review'
  s.context.brief = 'Build a prototype'
  add(s, 'You', 'Review this')
  add(s, 'GPT', 'Test the flow', { live: true })
  add(s, 'Claude', 'Check margins', { manual: true })
  const md = sessionMarkdown(s)
  assert.ok(md.startsWith('# Review\n\n## Shared context\n\nbrief — Build a prototype'))
  assert.ok(md.includes('### You\n\nReview this'))
  assert.ok(md.includes('### GPT (live)\n\nTest the flow'))
  assert.ok(md.endsWith('### Claude (imported)\n\nCheck margins\n\n## Synthesis\n\n'))
})

test('a session answered in the background shows it in the sidebar', async (t) => {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { SessionMenu } = await vite.ssrLoadModule('/src/components/SessionMenu.tsx')
  const [asked, other] = [freshSession(), freshSession()]
  asked.title = 'Launch plan'
  const row = (session, store) =>
    renderToStaticMarkup(createElement(SessionMenu, { store, session, sidebar: true }))
  const runs = new Map([[asked.id, { id: asked.id }]])
  const shows = /aria-label="Launch plan, replying".*<svg[^>]*replying"/
  assert.match(row(asked, { runs, session: other }), shows)
  assert.match(row(asked, { runs, session: asked, directory: true }), shows)
  // On screen, the conversation shows it already.
  assert.doesNotMatch(row(asked, { runs, session: asked }), /replying/)
  assert.doesNotMatch(row(other, { runs, session: asked }), /replying/)
  assert.doesNotMatch(row(asked, { runs: new Map(), session: other }), /replying/)
})
