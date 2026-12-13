import { pairedSession } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { searchShortcut } from '../src/shortcuts.js'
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

test('session search uses Command or Control K without intercepting other bindings or composition', () => {
  for (const modifier of ['metaKey', 'ctrlKey']) {
    const event = { key: 'k', [modifier]: true }
    assert.equal(searchShortcut(event), true)
    assert.equal(searchShortcut({ ...event, key: 'K' }), true)
    for (const flag of ['altKey', 'shiftKey', 'defaultPrevented', 'isComposing']) {
      assert.equal(searchShortcut({ ...event, [flag]: true }), false)
    }
    assert.equal(searchShortcut({ ...event, key: 's' }), false)
  }
  assert.equal(searchShortcut({ key: 'k', metaKey: false, ctrlKey: false }), false)
})
