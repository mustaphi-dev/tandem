import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPrompt } from '../core/prompt.ts'
import { safeSources, searchQuery, wantsSources, wikiResults } from '../core/search.ts'
import { freshSession } from '../src/workspace.js'

test('search runs when sources are asked for, and the query stays short', () => {
  assert.equal(wantsSources('compare the options and cite sources'), true)
  assert.equal(wantsSources('search for talent on the platform'), false)
  assert.equal(searchQuery('@GPT /parallel compare agent marketplaces for hiring'), 'compare agent marketplaces hiring')
})

const owner = 'what are the most trending ADEs out there for developers?'

// Titles and order recorded from en.wikipedia.org on 2026-12-19 with the request server/search.ts builds,
// for the raw question and for its keyword query. Snippets are shortened excerpts of the real ones.
const wiki = (...pages) => ({ query: { search: pages.map(([title, snippet]) => ({ title, snippet })) } })
const ownerRaw = wiki(
  ['Call of Duty: Modern Warfare 3', 'The headsets <span class="searchmatch">are</span> distinguished by custom audio presets'],
  ['Grand Theft Auto: San Andreas', '5th Annual Game <span class="searchmatch">Developers</span> Choice Awards'],
  ['Dating', 'in 1896 in the writings of George <span class="searchmatch">Ade</span>, a columnist'],
  ['Jersey City, New Jersey', 'ranked 31st <span class="searchmatch">out</span> of the 100 most populous cities'],
)
const ownerKeywords = wiki(
  ['Grand Theft Auto: San Andreas', 'five at the Game <span class="searchmatch">Developers</span> Choice Awards'],
  ['Call of Duty: Modern Warfare 3', 'with the latter <span class="searchmatch">developers</span> co-developing multiplayer'],
  ['List of sundown towns in the United States', 'Onibada, <span class="searchmatch">Ade</span> (July 22, 2021).'],
  ['1860s', 'February 9 – George <span class="searchmatch">Ade</span>, American writer'],
)

test("the owner's ADE question shows no unrelated Wikipedia links", () => {
  assert.equal(searchQuery(owner), 'trending ades developers')
  assert.deepEqual(wikiResults(ownerRaw, owner), [])
  assert.deepEqual(wikiResults(ownerKeywords, searchQuery(owner)), [])
})

test('a page whose title shares a word with the question is kept', () => {
  assert.equal(searchQuery('who won the 2022 world cup'), 'won 2022 world cup')
  const found = wikiResults(
    wiki(['2022 FIFA World Cup', 'The 22nd FIFA World Cup'], ['Dating', 'No shared word.']),
    'who won the 2022 world cup',
  )
  assert.deepEqual(found.map((item) => item.url), ['https://en.wikipedia.org/wiki/2022_FIFA_World_Cup'])
})

test('keywords match in scripts other than Latin', () => {
  const found = wikiResults(wiki(['東京タワー', '電波塔'], ['大阪城', '城']), '東京タワー の 高さ')
  assert.deepEqual(found.map((item) => item.title), ['東京タワー'])
})

test('only wikipedia pages from the lookup can be cited', () => {
  const found = wikiResults(
    {
      query: {
        search: [
          { title: 'AI agent', snippet: 'An <span class="searchmatch">agent</span> that acts.' },
          { title: 'Marketplace', snippet: 'A place to trade.' },
        ],
      },
    },
    'compare agent marketplaces for hiring',
  )
  assert.equal(found.length, 2)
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
