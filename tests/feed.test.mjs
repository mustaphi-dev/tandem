import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { currentTurn, feedNudge, feedPin, railLines, railStart } from '../src/feed.ts'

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

test('a long chat draws a window of lines that always holds the current message', () => {
  assert.equal(railStart(5, 4), 0)
  assert.equal(railStart(200, 0), 0)
  assert.equal(railStart(200, 199), 200 - railLines)
  for (let i = 0; i < 200; i++) {
    const start = railStart(200, i)
    assert.ok(start <= i && i < start + railLines)
  }
})

test('hidden labels in the chat stay inside its scroll area, so a jump cannot scroll the page', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
  assert.match(css, /#feed,\n#doc-body \{[^}]*position: relative;/)
})
