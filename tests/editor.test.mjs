import { exampleData } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { freshSession, add, latest, dirty } from '../src/workspace.js'
import { beginEdit, commitDraft } from '../src/editor.ts'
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
