import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sessionGroups } from '../src/session.ts'

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime()
const now = at(2026, 12, 26, 9)
const s = (title, updated, pinned) => ({ title, updated, pinned })

test('sessions are grouped by calendar day, with pinned ones first', () => {
  const list = [
    s('pinned', at(2026, 1, 1), true),
    s('midnight', at(2026, 12, 26, 0)),
    s('late yesterday', at(2026, 12, 25, 23)),
    s('week', at(2026, 12, 19, 0)),
    s('month', at(2026, 12, 18, 23)),
    s('old', at(2026, 11, 25)),
  ]
  assert.deepEqual(
    sessionGroups(list, now).map(([label, items]) => [label, items.map((i) => i.title)]),
    [
      ['Pinned', ['pinned']],
      ['Today', ['midnight']],
      ['Yesterday', ['late yesterday']],
      ['Previous 7 days', ['week']],
      ['Previous 30 days', ['month']],
      ['Older', ['old']],
    ],
  )
})

test('empty groups are left out and a clock running ahead still counts as today', () => {
  assert.deepEqual(sessionGroups([], now), [])
  assert.deepEqual(sessionGroups([s('ahead', now + 5000)], now)[0][0], 'Today')
})
