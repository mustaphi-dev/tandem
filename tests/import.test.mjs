import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleData } from './example-fixture.mjs'
import { exportTranscript } from '../src/imports/session.js'

test('a downloaded transcript keeps speakers, text, dates and simulation labels', () => {
  const { messages } = exampleData().sessions[0]
  const saved = JSON.parse(exportTranscript({ title: 'Trip', messages }))
  assert.equal(saved.format, 'tandem-transcript-v1')
  assert.deepEqual(
    saved.messages.map((m) => [m.author, m.content, m.timestamp]),
    messages.map((m) => [m.author, m.text, m.time]),
  )
  assert.equal(saved.messages[1].simulated, true)
})
