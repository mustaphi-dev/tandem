import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPrompt } from '../core/prompt.ts'
import { safeSources } from '../core/search.ts'
import { freshSession } from '../src/workspace.js'

test('only https links with a title and no username or password can be cited', () => {
  assert.deepEqual(
    safeSources([
      { title: 'Kept', url: 'https://example.com/a', snippet: 'yes' },
      { title: 'Plain', url: 'http://example.com/b', snippet: 'no' },
      { title: 'Login', url: 'https://user:pass@example.com/c', snippet: 'no' },
      { title: 'User only', url: 'https://user@example.com/d', snippet: 'no' },
      { title: 'Script', url: 'javascript:alert(1)', snippet: 'no' },
      { title: 'No link', snippet: 'no' },
      { title: '', url: 'https://example.com/e', snippet: 'no' },
    ]).map((item) => item.url),
    ['https://example.com/a'],
  )
  const many = Array.from({ length: 12 }, (_, i) => ({ title: 'P' + i, url: 'https://example.com/' + i }))
  assert.equal(safeSources(many).length, 10)
})

test('shared files and pages on an old session’s turn are part of the reply prompt', () => {
  const s = freshSession()
  s.team = [{ handle: 'GPT', family: 'GPT' }]
  s.lead = 'GPT'
  s.roles = { GPT: { name: 'Editor', task: '' } }
  s.context.files = [{ kind: 'file', id: 'abcdabcdabcdabcd', name: 'notes.md', text: 'Charge a placement fee.' }]
  s.messages.push({
    id: 'u',
    author: 'You',
    text: 'compare marketplaces and cite sources',
    request: 'compare marketplaces and cite sources',
    time: 1,
    sources: [
      { title: 'Marketplace', url: 'https://en.wikipedia.org/wiki/Marketplace', snippet: 'A market.' },
      { title: 'Not https', url: 'http://example.com', snippet: 'Ignore me.' },
    ],
  })
  const prompt = buildPrompt(s, s.team[0], 'reply', 'Ada')
  assert.match(prompt, /Charge a placement fee/)
  assert.match(prompt, /https:\/\/en\.wikipedia\.org\/wiki\/Marketplace/)
  assert.match(prompt, /cite only those URLs/)
  assert.doesNotMatch(prompt, /example\.com/)
})
