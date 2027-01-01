// The format menu decides what kind of document a synthesis is (issue #274).
import test from 'node:test'
import assert from 'node:assert/strict'
import { BUDGET, buildPrompt, shapes } from '../core/prompt.ts'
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
  // The earlier messages are there to look things up, apart from the new ones (#300).
  assert.match(text, /Earlier conversation\nYou — Plan a free trial[^]*New turns\nYou — It costs £7/)
  assert.ok(!text.includes(shapes['Action plan']))
})
test('a long list reaches the synthesis whole: the first time, on an update and on a rewrite', () => {
  const items = Array.from({ length: 60 }, (_, i) => `${i + 1}. tool-${i + 1}: ` + 'why it helps '.repeat(15))
  const list = items.join('\n')
  assert.ok(list.length > 10000)
  const first = session('Outline')
  first.messages.push({ id: 'list', author: 'GPT', text: list, time: 3, live: true })
  const draft = { ...version('Outline', '# Tools'), at: first.messages.length }
  const rewrite = { ...first, versions: [draft] }
  const update = structuredClone(rewrite)
  update.messages.push({ id: 'more', author: 'You', text: 'Add every tool', time: 4 })
  for (const s of [first, rewrite, update]) assert.ok(prompt(s).includes(list))
  assert.match(prompt(rewrite), /The previous draft may be incomplete/)
  // A chat with more than fits stays within the limit, and the newest message is never the one cut.
  for (let i = 0; i < 12; i++)
    first.messages.push({ id: 'x' + i, author: 'GPT', text: 'x'.repeat(9000), time: 5, live: true })
  first.messages.push({ id: 'end', author: 'GPT', text: list, time: 6, live: true })
  assert.ok(prompt(first).length <= BUDGET && prompt(first).includes(list))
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
test('one model writes the synthesis, and the others are told to leave it out (#302)', () => {
  const s = session('Summary')
  s.team.push({ ...agent, handle: 'Mistral', family: 'Mistral' })
  Object.assign(s.messages.at(-1), { recipients: ['GPT', 'Mistral'], synthesis: true })
  assert.match(buildPrompt(s, s.team[0]), /Synthesis: write/)
  const other = buildPrompt(s, s.team[1])
  assert.match(other, /About the synthesis[^]*GPT writes it after your reply/)
  assert.doesNotMatch(other, /Synthesis: write/)
  s.messages.at(-1).synthesis = undefined
  assert.doesNotMatch(buildPrompt(s, s.team[1]), /About the synthesis/)
})
test('a reply is not told how to write the document', () => {
  assert.doesNotMatch(buildPrompt(session('Summary'), agent), /Before you write/)
})
