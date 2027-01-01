// The person's message and the closing rules reach the model whole, however many files come with it (#322).
import test from 'node:test'
import assert from 'node:assert/strict'
import { BUDGET, buildPrompt, mostRead } from '../core/prompt.ts'
import { freshSession } from '../src/workspace.js'

const words = (length) => 'lorem ipsum dolor '.repeat(Math.ceil(length / 18)).slice(0, length)
const jobs = {
  GPT: { name: 'Planner', task: 'Plan it', step: 'prepare' },
  Claude: { name: 'Writer', task: 'Write it', step: 'make' },
  Mistral: { name: 'Critic', task: 'Check it', step: 'check' },
}
function session({ text, files, size, before = [], roles = { GPT: { name: '', task: '' } } }) {
  const s = freshSession()
  s.team = Object.keys(roles).map((handle) => ({ handle, family: handle }))
  s.roles = roles
  const attachments = Array.from({ length: files }, (_, i) => ({
    kind: 'file',
    id: String(i).padStart(16, '0'),
    name: 'src/file' + i + '.ts',
    text: words(size),
  }))
  s.messages = [
    ...before.map((said, i) => ({ id: 'b' + i, author: i % 2 ? 'GPT' : 'You', live: true, time: 1, text: said })),
    { id: 'q', author: 'You', time: 2, text, recipients: Object.keys(roles), attachments },
  ]
  return s
}
const question = 'Find out why the login test fails in these files, and say which line to change first. THE END'
const long = 'START ' + words(20000) + ' THE END'

// 24,000 characters is the least a connected model is given.
for (const budget of [24000, BUDGET, mostRead])
  test('the message is whole with any number of files, at ' + budget + ' characters', () => {
    for (const files of [1, 20, 25, 100, 300])
      for (const text of budget > 24000 ? [question, long] : [question])
        for (const before of [[], ['hi', 'Hello!'], Array(30).fill(words(3000))]) {
          const s = session({ text, files, size: Math.ceil((budget * 1.5) / files), before })
          const prompt = buildPrompt(s, s.team[0], 'reply', '', '', [], budget)
          const at = files + ' files, ' + text.length + ' characters, ' + before.length + ' before'
          assert.ok(prompt.length <= budget, at)
          assert.ok(prompt.endsWith('\n' + text), at)
          assert.match(prompt, /Attached reference\n/, at)
        }
  })

test('with roles, the rules after the message are whole too', () => {
  const last = (files, size) => {
    const s = session({ text: question, files, size, roles: jobs })
    const prompt = buildPrompt(s, s.team.at(-1), 'reply', '', '', [], BUDGET)
    assert.ok(prompt.length <= BUDGET)
    return prompt.slice(prompt.lastIndexOf(question))
  }
  const whole = last(1, 100)
  assert.ok(whole.length > question.length + 100, 'rules follow the message')
  for (const files of [25, 100]) assert.equal(last(files, 8000), whole)
})

test('a long message leaves room for the chat before it, a note and its files', () => {
  const s = session({ text: 'START ' + words(70000) + ' THE END', files: 30, size: 8000, before: ['We chose blue.', words(50000)] })
  s.context.brief = 'Keep it short.'
  const prompt = buildPrompt(s, s.team[0], 'reply', '', '', [], BUDGET)
  assert.ok(prompt.endsWith(' THE END') && prompt.includes('\nSTART '))
  assert.match(prompt, /Brief\nKeep it short\./)
  assert.match(prompt, /src\/file29\.ts/)
  assert.ok(prompt.slice(prompt.indexOf('\nTranscript\n')).includes('\nI — lorem'))
})
