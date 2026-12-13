import { exampleData } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { freshSession, add, latest, dirty } from '../src/workspace.js'
import { beginEdit, combineTakeaways, commitDraft, synthesisState } from '../src/editor.ts'
test('long edits create one version and preserve the earlier draft', () => {
  const s = exampleData().sessions[0],
    previous = latest(s)
  beginEdit(s)
  s.workingDraft += '\n\n# Appendix\n' + 'A very long note.\n'.repeat(5000)
  assert.equal(latest(s), previous)
  assert.ok(commitDraft(s))
  assert.equal(latest(s).number, previous.number + 1)
  assert.doesNotMatch(previous.text, /Appendix/)
  assert.match(latest(s).text, /Appendix/)
})
test('empty edits never overwrite the previous version', () => {
  const s = exampleData().sessions[0],
    before = latest(s)
  beginEdit(s)
  s.workingDraft = '  '
  assert.equal(commitDraft(s), false)
  assert.equal(latest(s), before)
  assert.equal(s.workingDraft, '  ')
})
test('incoming responses stay pending while editing even the first draft', () => {
  const s = freshSession()
  beginEdit(s)
  s.workingDraft = '# Before'
  add(s, 'GPT', 'Consider a fallback date.')
  assert.ok(commitDraft(s))
  assert.ok(dirty(s))
})
test('unchanged edits do not duplicate the draft', () => {
  const s = exampleData().sessions[0]
  beginEdit(s)
  commitDraft(s)
  assert.equal(s.versions.length, 1)
})

test('synthesis works without a model and only creates a version for new content', () => {
  const s = freshSession()
  assert.equal(synthesisState(s), 'empty')
  assert.equal(combineTakeaways(s), false)
  s.context.brief = 'Review the rollout.'
  assert.equal(synthesisState(s), 'create')
  assert.equal(combineTakeaways(s), true)
  assert.equal(synthesisState(s), 'current')
  assert.equal(combineTakeaways(s), false)
  assert.equal(combineTakeaways(s, true), false)
  assert.equal(s.versions.length, 1)
  const first = structuredClone(latest(s))
  add(s, 'Claude', 'Start in one city.', { manual: true })
  assert.equal(synthesisState(s), 'update')
  assert.equal(combineTakeaways(s), true)
  assert.equal(synthesisState(s), 'current')
  assert.ok(latest(s).text.startsWith(first.text))
  assert.match(latest(s).text, /Start in one city/)
  assert.deepEqual(s.versions[0], first)
  s.context.constraints = 'No new spending.'
  assert.equal(synthesisState(s), 'update')
  assert.equal(combineTakeaways(s), true)
  assert.match(latest(s).text, /No new spending/)
  assert.equal(s.versions.length, 3)
})

test('a local update respects unsaved edits and rebuilding preserves version history', () => {
  const s = freshSession()
  add(s, 'You', 'Set a launch date.')
  add(s, 'GPT', 'Launch on Monday.', { simulated: true })
  assert.ok(combineTakeaways(s))
  beginEdit(s)
  s.workingDraft += '\n\nOwner is Lee.'
  add(s, 'Claude', 'Send an invite.', { live: true })
  assert.equal(synthesisState(s), 'editing')
  assert.equal(combineTakeaways(s), false)
  assert.equal(combineTakeaways(s, true), false)
  assert.ok(commitDraft(s))
  assert.equal(synthesisState(s), 'update')
  assert.ok(combineTakeaways(s))
  const appended = latest(s)
  assert.match(appended.text, /Owner is Lee/)
  assert.match(appended.text, /Send an invite/)
  assert.ok(combineTakeaways(s, true))
  assert.doesNotMatch(latest(s).text, /Owner is Lee/)
  assert.match(latest(s).text, /Launch on Monday/)
  assert.match(latest(s).text, /Send an invite/)
  assert.equal(s.versions.at(-2), appended)
  assert.equal(synthesisState(s), 'current')
})

test('editing the brief twice keeps a single revision and retains earlier versions', () => {
  const s = freshSession()
  add(s, 'You', 'Plan a trip.')
  assert.ok(combineTakeaways(s))
  s.context.brief = 'Weekend away.'
  assert.ok(combineTakeaways(s))
  const earlier = latest(s)
  s.context.constraints = 'Travel by train.'
  assert.ok(combineTakeaways(s))
  assert.equal((latest(s).text.match(/## Revised brief/g) || []).length, 1)
  assert.match(latest(s).text, /Travel by train/)
  assert.doesNotMatch(earlier.text, /Travel by train/)
  assert.equal(s.versions.length, 3)
})

test('failed and duplicate replies alone do not prompt another update', () => {
  const s = freshSession()
  add(s, 'GPT', 'Ask about dates.')
  assert.ok(combineTakeaways(s))
  add(s, 'Claude', '', { error: 'offline' })
  add(s, 'GPT', 'Ask about dates.')
  assert.equal(synthesisState(s), 'current')
  assert.equal(combineTakeaways(s), false)
  assert.equal(s.versions.length, 1)
  add(s, 'Claude', 'Suggest a date.')
  assert.equal(synthesisState(s), 'update')
})
