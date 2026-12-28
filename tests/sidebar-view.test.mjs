import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readView } from '../src/session.ts'

test('a missing or damaged sidebar setting falls back to everything open, newest first', () => {
  const fallback = { closed: [], sort: 'updated' }
  for (const bad of [
    null,
    '',
    '{',
    'null',
    '[]',
    '{"closed":"Pinned","sort":"toString"}',
    '{"sort":"date"}',
  ])
    assert.deepEqual(readView(bad), fallback)
  assert.deepEqual(readView('{"closed":["Pinned"],"sort":"name"}'), { closed: ['Pinned'], sort: 'name' })
})
