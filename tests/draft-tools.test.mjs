import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { EditorState } from '@codemirror/state'
import { format, insertImage } from '../src/format.ts'
import { Markdown } from '../src/components/Markdown.ts'
import { freshSession, snapshot } from '../src/workspace.js'
import { beginEdit, discardDraft, commitDraft } from '../src/editor.ts'
import { savedCover, imageSource, imageMime } from '../core/images.ts'
import { portableMarkdown } from '../src/images.ts'
import { createWriter } from '../src/storage.ts'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'

const id = 'f7a33abd01342afe'
const image = 'data:image/webp;base64,' + readFileSync('public/assets/roam.webp').toString('base64')
const markup = '![Lake](images/' + id + ')'
function state(doc, anchor = 0, head = doc.length) {
  return EditorState.create({ doc, selection: { anchor, head } })
}

test('selected text toggles marks and lines without swallowing adjacent text', () => {
  for (const [action, token] of [
    ['bold', '**'],
    ['italic', '_'],
    ['strike', '~~'],
    ['code', '`'],
  ]) {
    const start = state('a word here', 2, 6)
    const next = start.update(format(start, action)).state
    assert.equal(next.doc.toString(), 'a ' + token + 'word' + token + ' here')
    assert.equal(next.update(format(next, action)).state.doc.toString(), start.doc.toString())
  }
  const list = state('one\ntwo\nthree', 0, 8)
  const result = list.update(format(list, 'numbered')).state
  assert.equal(result.doc.toString(), '1. one\n2. two\nthree')
  assert.equal(result.update(format(result, 'list')).state.doc.toString(), '- one\n- two\nthree')
  const heading = state('# Title', 5, 5)
  const changed = heading.update(format(heading, 'h2')).state
  assert.equal(changed.doc.toString(), '## Title')
  assert.equal(changed.selection.main.head, 6)
  const link = state('Read more')
  const linked = link.update(format(link, 'link')).state
  assert.equal(linked.doc.toString(), '[Read more](https://)')
  assert.equal(linked.sliceDoc(linked.selection.main.from, linked.selection.main.to), 'https://')
})

test('image insertion safely separates Markdown blocks, exports include the image and cover', async () => {
  const start = state('IntroductionConclusion', 12, 12)
  const text = start.update(insertImage(start, id, 'Lake.webp')).state.doc.toString()
  assert.equal(text, 'Introduction\n\n' + markup + '\n\nConclusion')
  const s = freshSession()
  s.images = { [id]: image }
  const result = await portableMarkdown(s, { text, cover: id })
  assert.ok(result.startsWith('![Cover](' + image + ')'))
  assert.ok(result.includes('![Lake](' + image + ')'))
  assert.equal(imageMime('data:image/svg+xml;base64,AAAA'), undefined)
  assert.equal(imageMime('data:image/webp;base64,AAAA'), undefined)
})

test('only existing draft attachments can render, never remote images or chat content', () => {
  const s = freshSession()
  s.images = { [id]: '' }
  const render = (text, session) => renderToStaticMarkup(createElement(Markdown, { text, session }))
  assert.ok(render(markup, s).includes('src="/api/images/' + s.id + '/' + id + '"'))
  assert.doesNotMatch(render(markup), /<img/)
  assert.doesNotMatch(render(markup, freshSession()), /<img/)
  assert.doesNotMatch(render('![pixel](https://example.org/track)', s), /<img/)
  assert.doesNotMatch(render('![pixel](images/../../anything)', s), /<img/)
})

test('cover-only changes version correctly, cancel and restore keep the original and remove unused files', () => {
  const s = freshSession()
  s.cover = true
  s.versions.push({ text: '# Old', number: 1, at: 0, context: '{}', tag: 'Old' })
  beginEdit(s)
  assert.equal(s.draftCover, true)
  s.draftCover = id
  s.images = { [id]: image }
  discardDraft(s)
  assert.deepEqual(s.images, {})
  assert.equal(savedCover(s), true)
  beginEdit(s)
  s.images[id] = image
  s.draftCover = id
  assert.ok(commitDraft(s))
  assert.equal(savedCover(s), id)
  beginEdit(s)
  s.draftCover = false
  assert.ok(commitDraft(s))
  assert.equal(savedCover(s), false)
  assert.equal(imageSource(s, id), image)
  const first = s.versions[0]
  snapshot(s, first.text, 'Restored', { ...first, cover: savedCover(s, first) })
  assert.equal(savedCover(s), true)
  assert.equal(s.versions.length, 4)
})

test('attachments persist once, are private per session and owner, and follow deletion and stale-write guards', async (t) => {
  const runtime = { owner: 'user-a', display: 'A', db: await memoryDatabase(), secret: '' }
  const log = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (init.body) log.push(JSON.parse(init.body))
    return api.request(path, init, runtime)
  })
  const s = freshSession()
  s.images = { [id]: image }
  s.workingDraft = markup
  const writer = createWriter([], (msg) => assert.equal(msg, ''))
  writer.session(s)
  await writer.flush()
  assert.deepEqual(log[0].uploads, { [id]: image })
  assert.deepEqual(s.images, { [id]: '' })
  const src = imageSource(s, id)
  const read = (owner = runtime.owner, url = src) => api.request(url, {}, { ...runtime, owner })
  const file = await read()
  assert.equal(file.headers.get('content-type'), 'image/webp')
  assert.equal(Buffer.from(await file.arrayBuffer()).toString('base64'), image.split(',')[1])
  assert.equal((await read('user-b')).status, 404)
  assert.equal((await read('')).status, 401)
  assert.equal((await read('user-a', src.replace(s.id, 'other'))).status, 404)
  const db = await (await api.request('/api/workspace', {}, runtime)).text()
  assert.ok(!db.includes('base64,'))
  s.workingDraft += '\nMore'
  writer.session(s)
  await writer.flush()
  assert.deepEqual(log[1].uploads, {})
  const put = (body) =>
    api.request(
      '/api/records/' + s.id,
      { method: 'PUT', headers: { 'X-Tandem': '1' }, body: JSON.stringify(body) },
      runtime,
    )
  assert.equal((await put({ ...log[1], metadata: { images: {} } })).status, 409)
  assert.equal((await put({ ...log[1], uploads: { [id]: 'data:text/html;base64,AAAA' } })).status, 400)
  assert.equal((await read()).status, 200)
  writer.remove(s.id)
  await writer.flush()
  assert.equal((await read()).status, 404)
})
