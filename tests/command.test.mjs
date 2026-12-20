import test from 'node:test'
import assert from 'node:assert/strict'
import { commandChoices, commandRange, readCommand } from '../src/workspace.js'

test('a leading slash sets the mode for that message and leaves the rest as the request', () => {
  assert.deepEqual(readCommand('/critique the lock is too expensive', 'Co-create'), {
    mode: 'Critique',
    body: 'the lock is too expensive',
    command: true,
  })
  assert.deepEqual(readCommand('/co-create focus on the lock', 'Parallel'), {
    mode: 'Co-create',
    body: 'focus on the lock',
    command: true,
  })
  assert.deepEqual(readCommand('/review', 'Co-create'), { mode: 'Critique', body: '', command: true })
  assert.deepEqual(readCommand('hello /parallel', 'Handoff'), {
    mode: 'Handoff',
    body: 'hello /parallel',
    command: false,
  })
  assert.deepEqual(readCommand('/nope keep this', 'Co-create'), {
    mode: 'Co-create',
    body: '/nope keep this',
    command: false,
  })
})

test('the slash menu is only the command at the start of the draft', () => {
  assert.deepEqual(commandRange('/cr', 3), { start: 0, end: 3, query: 'cr' })
  assert.equal(commandRange('/critique the lock', 12), null)
  assert.deepEqual(
    commandChoices('cr').map((item) => item.name),
    ['Critique', 'Co-create'],
  )
  // Tab takes the first row, so a prefix of the mode's name beats the `create` alias (#110).
  assert.deepEqual(
    commandChoices('c').map((item) => item.name),
    ['Co-create', 'Critique'],
  )
  assert.deepEqual(
    commandChoices('').map((item) => item.name),
    ['Co-create', 'Parallel', 'Critique', 'Handoff'],
  )
  assert.deepEqual(
    commandChoices('rev').map((item) => item.name),
    ['Critique'],
  )
})
