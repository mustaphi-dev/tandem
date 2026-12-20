import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// The Radix portal renders nothing on the server, so the dialog frame is swapped for its children.
const frame = {
  name: 'dialog-frame',
  enforce: 'pre',
  resolveId: (id) => (id === './ui/dialog' ? '\0dialog-frame' : null),
  load: (id) => (id === '\0dialog-frame' ? 'export const Dialog = ({ children }) => children' : null),
}

test('import details name the member who imported the turn, when the server stamped one (ADR-0012)', async (t) => {
  const vite = await createServer({
    configFile: false,
    plugins: [frame],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { Dialogs } = await vite.ssrLoadModule('/src/components/Dialogs.tsx')
  const render = (message) =>
    renderToStaticMarkup(
      createElement(Dialogs, {
        store: {
          modal: 'importInfo',
          message,
          session: {
            team: [],
            lead: '',
            roles: {},
            versions: [],
            imports: { i1: { label: 'Imported from a call' } },
          },
        },
      }),
    )
  const turn = { id: 'm1', author: 'Ada', text: 'Notes', time: 1, manual: true, importId: 'i1' }
  const stamped = render({ ...turn, by: 'Bea', byId: 'bea' })
  assert.match(stamped, /Ada · Imported from a call/)
  assert.match(stamped, /Imported by Bea/)
  const unstamped = render(turn)
  assert.match(unstamped, /Ada · Imported from a call/)
  assert.doesNotMatch(unstamped, /Imported by/)
})
