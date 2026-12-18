import assert from 'node:assert/strict'
import test from 'node:test'
import { titleFrom } from '../src/workspace.js'

test('a session title is a short subject, not the first prompt', () => {
  assert.equal(
    titleFrom(
      'I wanna build an ai agent talent platform where businesses can hire agents to do work',
    ),
    'Ai agent talent platform',
  )
  assert.equal(titleFrom('What is the best ai product to develop in the world'), 'Best ai product to develop')
  assert.equal(titleFrom('Help me design a billing system.'), 'Billing system')
  assert.equal(titleFrom(''), 'New session')
})
