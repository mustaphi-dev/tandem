import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'

async function load(t) {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const menu = await vite.ssrLoadModule('/src/components/SessionMenu.tsx')
  const { Dialog } = await vite.ssrLoadModule('/src/components/ui/dialog.tsx')
  return { ...menu, Dialog }
}

test('deleting your own unshared session says it and its drafts go for good', async (t) => {
  const { deleteCopy } = await load(t)
  assert.deepEqual(deleteCopy({}), {
    title: 'Delete session?',
    body: 'This session and its drafts will be permanently deleted. This can’t be undone.',
    action: 'Delete',
  })
  assert.equal(deleteCopy({ members: [] }).body, deleteCopy({}).body)
})

test('deleting a shared session says everyone invited loses it too (#23)', async (t) => {
  const { deleteCopy } = await load(t)
  const body =
    'This session and its drafts will be permanently deleted for you and everyone you invited. This can’t be undone.'
  assert.deepEqual(deleteCopy({ shared: true }), { title: 'Delete session?', body, action: 'Delete' })
  assert.equal(deleteCopy({ members: [{ id: 'bea', name: 'Bea', role: 'edit' }] }).body, body)
})

test('a guest is asked to leave, not delete', async (t) => {
  const { deleteCopy } = await load(t)
  assert.deepEqual(deleteCopy({ shared: true, guest: { owner: 'ada', name: 'Ada', role: 'edit' } }), {
    title: 'Leave session?',
    body: 'You’ll lose access to this session. You’ll need its invite link to rejoin.',
    action: 'Leave',
  })
})

test('Cancel comes first, neither button submits or has an icon, and Delete waits for a running reply', async (t) => {
  const { DeleteActions } = await load(t)
  const render = (busy) =>
    renderToStaticMarkup(
      createElement(DeleteActions, { action: 'Delete', busy, cancel() {}, confirm() {} }),
    )
  const buttons = [...render(false).matchAll(/<button([^>]*)>(.*?)<\/button>/g)]
  assert.deepEqual(
    buttons.map((b) => b[2]),
    ['Cancel', 'Delete'],
  )
  for (const [, attributes] of buttons) assert.match(attributes, /type="button"/)
  assert.doesNotMatch(render(false), /<svg|<form/)
  const busy = [...render(true).matchAll(/<button([^>]*)>/g)]
  assert.doesNotMatch(busy[0][1], /disabled/)
  assert.match(busy[1][1], /disabled/)
})

// Radix renders the portal only in a browser, so this checks the props DeleteConfirm hands to Dialog.
test('the confirmation is an alert dialog described by its sentence, with focus starting on Cancel', async (t) => {
  const { DeleteConfirm, DeleteActions, Dialog, deleteCopy } = await load(t)
  const calls = []
  const session = { id: 's1', shared: true }
  const store = { runs: new Map(), deleteSession: (s) => calls.push(['delete', s.id]) }
  const cancelRef = { current: null }
  const dialog = DeleteConfirm({ store, session, cancelRef, close: () => calls.push(['close']) })
  assert.equal(dialog.type, Dialog)
  assert.equal(dialog.props.role, 'alertdialog')
  assert.equal(dialog.props.title, deleteCopy(session).title)
  assert.equal(dialog.props.description, deleteCopy(session).body)
  assert.equal(dialog.props.initialFocus, cancelRef)
  const actions = dialog.props.children
  assert.equal(actions.type, DeleteActions)
  assert.equal(actions.props.cancelRef, cancelRef)
  assert.equal(actions.props.busy, false)
  actions.props.cancel()
  assert.deepEqual(calls, [['close']])
  actions.props.confirm()
  assert.deepEqual(calls, [['close'], ['close'], ['delete', 's1']])
  const running = DeleteConfirm({ store: { ...store, runs: new Map([['s1', {}]]) }, session, cancelRef, close() {} })
  assert.equal(running.props.children.props.busy, true)
})
