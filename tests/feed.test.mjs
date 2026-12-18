import assert from 'node:assert/strict'
import test from 'node:test'
import { feedNudge, feedPin } from '../src/feed.ts'

test('a growing reply stays on screen without throwing the page', () => {
  assert.equal(feedNudge(0), 0)
  assert.equal(feedNudge(1), 0)
  assert.equal(feedNudge(24), 24)
  assert.equal(feedNudge(160), 160)
  assert.equal(feedNudge(161), 0)
  assert.equal(feedNudge(480), 0)
  assert.ok(feedPin < 48)
})
