import assert from 'node:assert/strict'
import test from 'node:test'
import { blink, face } from '../src/space/motion.ts'
import { keepIdea, takeIdea } from '../src/idea.ts'
import { readCommand } from '../src/workspace.js'

function memory() {
  const items = new Map()
  return {
    setItem: (key, value) => items.set(key, value),
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => items.delete(key),
  }
}

test('a landing idea survives authentication once, keeping the mode and per-message overrides', () => {
  const storage = memory()
  const text = '/critique A group travel planner'
  keepIdea(storage, text, 'Handoff')
  const draft = takeIdea(storage)
  assert.deepEqual(draft, { text, mode: 'Handoff' })
  assert.equal(readCommand(draft.text, draft.mode).mode, 'Critique')
  assert.equal(takeIdea(storage), null)
  keepIdea(storage, '', 'Parallel')
  assert.deepEqual(takeIdea(storage), { text: '', mode: 'Parallel' })
})

test('old prompts use account defaults and stale collaboration modes never reach the runner', () => {
  const storage = memory()
  storage.setItem('tandem.pending', 'previous idea')
  assert.deepEqual(takeIdea(storage), { text: 'previous idea', mode: undefined })
  keepIdea(storage, 'next', 'Parallel')
  storage.setItem('tandem.pendingMode', 'unknown')
  assert.deepEqual(takeIdea(storage), { text: 'next', mode: undefined })
  assert.equal(storage.getItem('tandem.pendingMode'), null)
})

test('all three portrait agents close their eyes immediately during password entry', () => {
  for (const index of [0, 1, 2]) {
    for (const time of [0, 0.1, 1.8, 4, 10]) {
      assert.equal(face(0, 0, blink(time, index, true)).open, 0.105)
    }
    assert.equal(blink(4, index, false), 1)
  }
})
