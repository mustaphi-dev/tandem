// The format menu decides what kind of document a synthesis is (issue #274).
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPrompt, shapes } from '../core/prompt.ts'
import { defaultFormats } from '../src/session.ts'
import { freshSession } from '../src/workspace.js'

const agent = { handle: 'GPT', family: 'GPT', accountId: 'tandem' }
function session(format, versions = [], later = []) {
  const s = freshSession()
  s.team = [agent]
  s.context.format = format
  s.messages = ['Plan a free trial', 'New users only', ...later].map((text, i) => ({
    id: 'm' + i,
    author: 'You',
    text,
    time: i + 1,
  }))
  s.versions = versions
  return s
}
const version = (format, text = '# Plan\n\n1. Build it.') => ({
  id: 'v',
  text,
  time: 9,
  at: 2,
  context: JSON.stringify({ format }),
})
const prompt = (s) => buildPrompt(s, agent, 'synthesis')

test('every format on the menu says what belongs in it, after the conversation', () => {
  for (const format of defaultFormats) {
    assert.ok(shapes[format], format)
    const text = prompt(session(format))
    assert.ok(text.indexOf(shapes[format]) > text.indexOf('New users only'), format)
  }
})
test('another format rewrites the draft from the whole conversation and keeps edits made by hand', () => {
  const text = prompt(session('Outline', [version('Action plan')]))
  assert.match(text, /written as “Action plan”\. The person now wants “Outline”/)
  assert.match(text, /added by the person by hand: keep every one/)
  assert.match(text, /Plan a free trial/, 'the draft may have left out what the new form needs')
  assert.ok(text.includes(shapes.Outline))
})
test('new messages change only what they are about', () => {
  const text = prompt(session('Action plan', [version('Action plan')], ['It costs £7']))
  assert.match(text, /Copy each line that the new turns do not change word for word/)
  assert.doesNotMatch(text, /Plan a free trial/)
  assert.ok(!text.includes(shapes['Action plan']))
})
test('Rewrite with nothing new writes the format again', () => {
  const text = prompt(session('Summary', [version('Summary')]))
  assert.ok(text.includes(shapes.Summary))
  assert.doesNotMatch(text, /Copy each line/)
})
test('images are kept when the draft has them, and never asked for when it has none', () => {
  assert.match(prompt(session('Outline', [version('Summary', '# T\n\n![Screen](a)')])), /Keep every image/)
  assert.match(prompt(session('Outline', [version('Summary')])), /Put no images/)
})
test('a format without a description, and a version without a readable context, still work', () => {
  assert.match(prompt(session('Memo')), /Write it as “Memo”\. Write the finished thing itself[^]*Give it a title/)
  const text = prompt(session('Summary', [{ ...version('Summary'), context: '' }]))
  assert.doesNotMatch(text, /The person now wants/)
})
test('a reply is not told how to write the document', () => {
  assert.doesNotMatch(buildPrompt(session('Summary'), agent), /Before you write/)
})
