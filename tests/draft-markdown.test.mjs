import assert from 'node:assert/strict'
import { test } from 'node:test'
import { displayMarkdown, storedMarkdown } from '../src/draft-markdown.ts'

test('image ids survive a trip through the visual editor', () => {
  const urls = new Map()
  const shown = displayMarkdown(
    'Before\n\n![Lake](images/abcdef0123456789)\n\nAfter',
    (id) => 'blob:local/' + id,
    urls,
  )
  assert.equal(shown, 'Before\n\n![Lake](blob:local/abcdef0123456789)\n\nAfter')
  assert.equal(storedMarkdown(shown, urls), 'Before\n\n![Lake](images/abcdef0123456789)\n\nAfter')
})
