import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from '../src/components/Markdown.ts'
import { inlineRuns, shapeReply, streamingParts } from '../src/prose.ts'

test('inline bullets under a number become nested list items', () => {
  const text = shapeReply(
    '1. **Applied Research** • Don’t just summarize papers • Audience is practitioners.\n2. **Debugging** • Turn the session into a short video.',
  )
  assert.match(text, /1\. \*\*Applied Research\*\*\n {3}- Don’t just summarize papers\n {3}- Audience is practitioners\./)
  const html = renderToStaticMarkup(createElement(Markdown, { text }))
  assert.equal(html.match(/<li>/g)?.length, 5)
  assert.match(html, /<ul>/)
  assert.doesNotMatch(html, /•/)
})

test('a bullet character inside code stays put', () => {
  const text = shapeReply('1. Keep `a • b` as one token • Then explain it.')
  assert.match(text, /`a • b`/)
  assert.match(text, /\n {3}- Then explain it\./)
})

test('a reply grows on its last line and leaves finished lines alone', () => {
  assert.deepEqual(streamingParts('Hello'), { done: '', tail: 'Hello', code: false })
  assert.deepEqual(streamingParts('Hello\n'), { done: 'Hello\n', tail: '', code: false })
  assert.deepEqual(streamingParts('Hello\nStill'), { done: 'Hello\n', tail: 'Still', code: false })
  const open = streamingParts('Done\n```js\nconst x = 1')
  assert.equal(open.done, 'Done\n')
  assert.equal(open.code, true)
  assert.match(open.tail, /```js/)
})

test('the line being typed can show bold before the markers close', () => {
  const runs = inlineRuns('2. **Systems')
  assert.deepEqual(runs, [
    { kind: 'text', value: '2. ' },
    { kind: 'strong', value: 'Systems' },
  ])
})
