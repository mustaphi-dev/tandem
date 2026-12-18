import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPrompt } from '../core/prompt.ts'
import { safeSources, searchQuery, wantsSources, wikiResults } from '../core/search.ts'
import { freshSession } from '../src/workspace.js'

test('search runs when sources are asked for, and the query stays short', () => {
  assert.equal(wantsSources('compare the options and cite sources'), true)
  assert.equal(wantsSources('search for talent on the platform'), false)
  assert.equal(searchQuery('@GPT /parallel compare agent marketplaces for hiring'), 'compare agent marketplaces for hiring')
})

test('only wikipedia pages from the lookup can be cited', () => {
  const found = wikiResults({
    query: {
      search: [
        { title: 'AI agent', snippet: 'An <span class="searchmatch">agent</span> that acts.' },
        { title: 'Marketplace', snippet: 'A place to trade.' },
      ],
    },
  })
  assert.equal(found[0].url, 'https://en.wikipedia.org/wiki/AI_agent')
  assert.equal(found[0].snippet, 'An agent that acts.')
  assert.deepEqual(
    safeSources([
      ...found,
      { title: 'Bad', url: 'javascript:alert(1)', snippet: 'no' },
      { title: 'Elsewhere', url: 'https://example.com/post', snippet: 'no' },
    ]).map((item) => item.url),
    found.map((item) => item.url),
  )
})

test('shared files and looked-up pages are part of the reply prompt', () => {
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
      { title: 'Off site', url: 'https://example.com', snippet: 'Ignore me.' },
    ],
  })
  const prompt = buildPrompt(s, s.team[0], 'reply', 'Ada')
  assert.match(prompt, /Charge a placement fee/)
  assert.match(prompt, /https:\/\/en\.wikipedia\.org\/wiki\/Marketplace/)
  assert.match(prompt, /cite only those URLs/)
  assert.doesNotMatch(prompt, /example\.com/)
})
