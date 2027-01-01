import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { freshSession } from '../src/workspace.js'

test('a message shows three photos and three files, and offers the rest (#315)', async (t) => {
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: false }) })
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  t.after(() => vite.close())
  const { AttachmentList } = await vite.ssrLoadModule('/src/components/Attachments.tsx')
  const photo = (_, i) => ({ id: 'p' + i, kind: 'image', name: 'Photo ' + i })
  const file = (_, i) => ({ id: 'f' + i, kind: 'file', name: 'Note ' + i + '.txt', text: 'Hi' })
  const show = (photos, files) => {
    const items = [...Array.from({ length: photos }, photo), ...Array.from({ length: files }, file)]
    const html = renderToStaticMarkup(createElement(AttachmentList, { items, session: freshSession() }))
    return [html.match(/file-chip image/g)?.length, html.match(/file-chip file/g)?.length, html]
  }
  const [photos, files, html] = show(20, 9)
  assert.deepEqual([photos, files], [3, 3])
  assert.match(html, /aria-label="Show all 20 photos">\+17</)
  assert.match(html, /aria-label="Show all 9 files">\+6</)
  // The ending stays when the name is cut, and is not said twice.
  assert.match(html, /Note 0<\/span>\.txt<\/span><\/span>/)
  assert.doesNotMatch(html, /TXT/)
  const few = show(3, 3)
  assert.deepEqual(few.slice(0, 2), [3, 3])
  assert.doesNotMatch(few[2], /Show all/)
})
