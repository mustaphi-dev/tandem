import { pairedSession } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { helpRows } from '../src/panels.js'
import { manualPrompt } from '../src/workspace.js'
import { catalogue, addMember } from '../src/models.ts'

const icon = () => ''
test('Each provider can hand off the current role without sending a request', () => {
  const session = pairedSession()
  for (const { family } of catalogue) {
    if (!session.roles[family])
      addMember(session, { handle: family, family }, { name: 'Editor', task: 'Review for ' + family })
    assert.ok(manualPrompt(session, family).includes(session.roles[family].task))
  }
  assert.match(JSON.stringify(helpRows(true, 'Ctrl').guide), /@all/)
})

test('Shortcuts use the current Send with Enter preference and platform modifier', () => {
  for (const modifier of ['Ctrl', '⌘']) {
    for (const enter of [true, false]) {
      const { keys } = helpRows(enter, modifier)
      assert.deepEqual(
        keys.find((k) => k[0] === 'Send message').slice(1),
        enter ? ['Enter'] : [modifier, 'Enter'],
      )
      assert.deepEqual(
        keys.find((k) => k[0] === 'Save synthesis'),
        ['Save synthesis', modifier, 'S'],
      )
    }
  }
})
