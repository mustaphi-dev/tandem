// Shared context keeps every change: made while a file is read, or on another device (#324).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Store } from '../src/store.ts'
import { openWorkspace } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { invite, join } from '../server/sharing.ts'
import { api } from '../server/api.ts'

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
for (const [key, value] of Object.entries(fake)) Object.defineProperty(globalThis, key, { configurable: true, value })

const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
test.after(() => vite.close())
const { ContextPanel } = await vite.ssrLoadModule('/src/components/Context.tsx')

/** What the open panel shows now, with the handlers a person would set off. */
function panel(store) {
  let tree
  renderToStaticMarkup(createElement(() => (tree = ContextPanel({ store }))))
  const all = []
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node?.props) return
    all.push(node.props)
    walk(node.props.children)
  }
  walk(tree)
  const note = all.find((p) => p['aria-label'] === 'Note for every model')
  const drop = all.find((p) => p.onDrop)
  return {
    note: note.value,
    type: (value) => note.onChange({ target: { value } }),
    drop: (...files) => drop.onDrop({ preventDefault() {}, dataTransfer: { files } }),
    remove: (name) => all.find((p) => p.label === 'Remove ' + name).onClick(),
  }
}
/** A text file that is only read when told. */
function slow(name) {
  const file = new File(['Text of ' + name], name, { type: 'text/plain' })
  const ready = Promise.withResolvers()
  file.slice = () => ({ arrayBuffer: () => ready.promise.then(() => new TextEncoder().encode('Text of ' + name).buffer) })
  return { file, read: async () => (ready.resolve(), await new Promise((r) => setTimeout(r, 50))) }
}
const names = (s) => (s.context.files || []).map((f) => f.name)

let owner = 'ada'
async function open(t) {
  const db = await memoryDatabase()
  owner = 'ada'
  t.mock.method(globalThis, 'fetch', (path, init) =>
    api.request(path, init, { db, owner, display: owner, secret: '' }),
  )
  const as = async (who, run) => {
    owner = who
    try {
      return await run()
    } finally {
      owner = 'ada'
    }
  }
  return { db, as, load: async () => new Store(await openWorkspace()) }
}

test('what changes while a file is read is kept, and so is the file', async (t) => {
  const { load } = await open(t)
  const store = await load()
  const [old, late, other] = [slow('old.txt'), slow('late.txt'), slow('other.txt')]
  panel(store).drop(old.file)
  await old.read()
  assert.deepEqual(names(store.session), ['old.txt'])

  const before = panel(store)
  before.drop(late.file)
  before.type('Keep it short')
  panel(store).remove('old.txt')
  panel(store).drop(other.file)
  await other.read()
  await late.read()
  assert.equal(panel(store).note, 'Keep it short')
  assert.deepEqual(names(store.session), ['other.txt', 'late.txt'])

  await store.writer.flush()
  const again = await load()
  const saved = again.db.sessions.find((s) => s.id === store.session.id)
  assert.equal(saved.context.brief, 'Keep it short')
  assert.deepEqual(names(saved), ['other.txt', 'late.txt'])
})

test('a file read for a session that is no longer open goes to that session', async (t) => {
  const { load } = await open(t)
  const store = await load()
  panel(store).type('First')
  const first = store.session
  const late = slow('late.txt')
  panel(store).drop(late.file)
  store.create()
  assert.notEqual(store.session, first)
  panel(store).type('Second')
  await late.read()
  await store.writer.flush()
  assert.deepEqual(names(first), ['late.txt'])
  assert.deepEqual(names(store.session), [])
  const again = await load()
  assert.deepEqual(again.db.sessions.map((s) => s.context.brief).filter(Boolean).sort(), ['First', 'Second'])
})

test('typing in the open panel keeps a change from another tab', async (t) => {
  const { load } = await open(t)
  const here = await load()
  panel(here).type('Plan')
  await here.writer.flush()
  const there = await load()
  there.use(there.db.sessions.find((s) => s.id === here.session.id))
  const added = slow('added.txt')
  panel(there).drop(added.file)
  await added.read()
  await there.writer.flush()
  const opened = panel(here)
  await here.writer.check()
  opened.type('Plan B')
  await here.writer.flush()
  assert.equal(here.session.context.brief, 'Plan B')
  assert.deepEqual(names(here.session), ['added.txt'])
})

test('in a shared session, what is being typed stays when the other person’s change arrives', async (t) => {
  const { db, as, load } = await open(t)
  const ada = await load()
  panel(ada).type('Plan')
  await ada.writer.flush()
  const { id } = ada.session
  await join(db, 'bea', 'Bea', await invite(db, 'ada', id, 'Ada'))
  ada.session.shared = true
  await ada.poll()
  const bea = await as('bea', load)
  await as('bea', async () => {
    bea.use(bea.db.sessions.find((s) => s.id === id))
    await new Promise((r) => setTimeout(r, 50))
    await bea.poll()
  })
  const added = slow('added.txt')
  panel(ada).drop(added.file)
  await added.read()
  await ada.writer.flush()
  await as('bea', async () => {
    panel(bea).type('Plan B')
    await bea.poll()
    assert.equal(panel(bea).note, 'Plan B', 'not put back while it waits to be saved')
    assert.deepEqual(names(bea.session), ['added.txt'])
    // The answer to this poll is from before the save, and arrives after it.
    const poll = bea.poll()
    await bea.writer.flush()
    await poll
    assert.equal(panel(bea).note, 'Plan B')
  })
  await ada.poll()
  assert.equal(panel(ada).note, 'Plan B')
  assert.deepEqual(names(ada.session), ['added.txt'])
  // With nothing waiting here, the newest copy is shown.
  panel(ada).type('Plan C')
  await ada.writer.flush()
  await as('bea', () => bea.poll())
  assert.equal(panel(bea).note, 'Plan C')
})
