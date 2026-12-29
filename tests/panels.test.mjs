import { pairedSession } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { newSessionKeys, newSessionShortcut, searchShortcut } from '../src/shortcuts.js'
import { guide, shortcutGroups } from '../src/panels.js'
import { commandMode, manualPrompt } from '../src/workspace.js'
import { catalogue, addMember } from '../src/models.ts'

const icon = () => ''
test('Each provider can hand off the current role without sending a request', () => {
  const session = pairedSession()
  for (const { family } of catalogue) {
    if (!session.roles[family])
      addMember(session, { handle: family, family }, { name: 'Editor', task: 'Review for ' + family })
    assert.ok(manualPrompt(session, family).includes(session.roles[family].task))
  }
  assert.match(JSON.stringify(guide), /@all/)
})

test('Enter sends, Shift+Enter inserts a line, and save uses the platform modifier', () => {
  for (const modifier of ['Ctrl', '⌘']) {
    const keys = shortcutGroups(modifier).flatMap(([, rows]) => rows)
    assert.ok(
      shortcutGroups(modifier)
        .find(([title]) => title === 'In the message box')[1]
        .some(([label]) => label === 'Start a new line'),
    )
    assert.deepEqual(
      keys.find(([label]) => label === 'Send message'),
      ['Send message', 'Enter'],
    )
    assert.deepEqual(
      keys.find(([label]) => label === 'Start a new line'),
      ['Start a new line', 'Shift', 'Enter'],
    )
    assert.deepEqual(
      keys.find(([label]) => label === 'Save synthesis'),
      ['Save synthesis', modifier, 'S'],
    )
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

test('a new session opens with Command or Control, Shift and O only', () => {
  for (const modifier of ['metaKey', 'ctrlKey']) {
    const event = { key: 'O', shiftKey: true, [modifier]: true }
    assert.equal(newSessionShortcut(event), true)
    for (const flag of ['altKey', 'defaultPrevented', 'isComposing'])
      assert.equal(newSessionShortcut({ ...event, [flag]: true }), false)
    assert.equal(newSessionShortcut({ ...event, shiftKey: false }), false)
  }
  assert.equal(newSessionShortcut({ key: 'O', shiftKey: true, metaKey: false, ctrlKey: false }), false)
})
test('Command or Control and N opens a new session where the browser passes it on', () => {
  assert.equal(newSessionShortcut({ key: 'n', metaKey: true }, true), true)
  assert.equal(newSessionShortcut({ key: 'n', ctrlKey: true }, false), true)
  // Control + N moves down a line on a Mac.
  assert.equal(newSessionShortcut({ key: 'n', ctrlKey: true }, true), false)
  for (const flag of ['shiftKey', 'altKey', 'defaultPrevented', 'isComposing'])
    assert.equal(newSessionShortcut({ key: 'n', metaKey: true, [flag]: true }, true), false)
  const row = (installed) =>
    shortcutGroups('⌘', installed)[0][1].filter(([label]) => label.startsWith('New session'))
  assert.deepEqual(row(true), [['New session', '⌘', 'N']])
  assert.equal(row(false).length, 2)
})
test('every command in the guide is one the message box knows', () => {
  const commands = JSON.stringify(guide).match(/\/[a-z][a-z-]+/g)
  assert.ok(commands.length > 3)
  for (const command of commands) assert.ok(commandMode(command.slice(1)), command)
})

test('the sidebar names the keys that open a session where Tandem is running', () => {
  assert.equal(newSessionKeys(true, true), '⌘N')
  assert.equal(newSessionKeys(true, false), '⌘⇧O')
  assert.equal(newSessionKeys(false, true), 'Ctrl N')
  assert.equal(newSessionKeys(false, false), 'Ctrl Shift O')
})
