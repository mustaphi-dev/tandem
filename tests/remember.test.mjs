import test from 'node:test'
import assert from 'node:assert/strict'

const stored = new Map()
globalThis.localStorage = {
  getItem: (k) => stored.get(k) ?? null,
  setItem: (k, v) => void stored.set(k, v),
  removeItem: (k) => void stored.delete(k),
}
const { choice, choose, remember } = await import('../src/remember.ts')

test('preferences are stored only after the person accepts, and rejecting removes them', () => {
  remember('tandem.theme', 'Dark')
  assert.equal(stored.size, 0)
  choose(true)
  // What was set before the answer counts too.
  assert.equal(stored.get('tandem.theme'), 'Dark')
  remember('tandem.panel', 'closed')
  assert.equal(stored.get('tandem.panel'), 'closed')
  choose(false)
  assert.equal(choice(), 'no')
  remember('tandem.panel', 'open')
  assert.deepEqual([...stored], [['tandem.cookies', 'no']])
})

test('items from before the question go when the person rejects', () => {
  stored.clear()
  stored.set('tandem.sidebar', '{}')
  choose(false)
  assert.equal(stored.has('tandem.sidebar'), false)
})
