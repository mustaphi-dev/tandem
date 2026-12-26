import assert from 'node:assert/strict'
import test from 'node:test'
import { currentTurn, feedNudge, feedPin } from '../src/feed.ts'

test('a growing reply stays on screen without throwing the page', () => {
  assert.equal(feedNudge(0), 0)
  assert.equal(feedNudge(1), 0)
  assert.equal(feedNudge(24), 24)
  assert.equal(feedNudge(160), 160)
  assert.equal(feedNudge(161), 0)
  assert.equal(feedNudge(480), 0)
  assert.ok(feedPin < 48)
})

test('the current message is the last one above the reading line', () => {
  const tops = [20, 400, 900]
  assert.equal(currentTurn(tops, 0), 0)
  assert.equal(currentTurn(tops, 399), 0)
  assert.equal(currentTurn(tops, 400), 1)
  assert.equal(currentTurn(tops, 5000), 2)
})
