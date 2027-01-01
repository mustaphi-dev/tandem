import { test } from 'node:test'
import assert from 'node:assert/strict'
import { markMissingLinks } from '../core/links.ts'
import { runRound, synthesize } from '../core/runner.ts'
import { api } from '../server/api.ts'
import { freshSession } from '../src/workspace.js'

const hub = 'https://github.com/'
const session = (text = 'Name some skills') => ({
  ...freshSession(),
  messages: [{ id: 'q', author: 'You', text, time: 1 }],
})
const all = async (urls) => urls
const post = (urls, owner = 'tester') =>
  api.request(
    '/api/links',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tandem': '1', origin: 'http://localhost' },
      body: JSON.stringify({ urls }),
    },
    { owner, db: { atomic: async () => [[]] } },
  )

test('a GitHub link that leads nowhere becomes text, in every way a model writes one', async () => {
  const mark = (text, find = all) => markMissingLinks(text, session(), find)
  for (const [before, after] of [
    [
      `**[superpowers/skills](${hub}superpowers/skills)**: good`,
      '**superpowers/skills (link not found)**: good',
    ],
    [`[\`a/b\`](${hub}a/b "title")`, '`a/b` (link not found)'],
    [`See ${hub}a/b.`, 'See github.com/a/b (link not found).'],
    [`<${hub}a/b>`, 'github.com/a/b (link not found)'],
    [`[${hub}a/b](${hub}a/b)`, 'github.com/a/b (link not found)'],
    [`| [A](${hub}a/b) | 1 |`, '| A (link not found) | 1 |'],
    [`URL: \`${hub}a/b\``, 'URL: github.com/a/b (link not found)'],
  ])
    assert.equal(await mark(before), after)
  const code = `\`git clone ${hub}you/repo\`\n\`\`\`sh\ngit clone ${hub}you/repo.git\n\`\`\``
  assert.equal(await mark(code), code, 'an example in code stays')
  const other = '[docs](https://example.com/github.com/a/b)'
  assert.equal(await mark(other), other)
  const both = `[A](${hub}a/b) and [C](${hub}c/d)`
  assert.equal(await mark(both, async () => [hub + 'c/d']), `[A](${hub}a/b) and C (link not found)`)
})

test('links stay when the check fails, and the person’s own are never asked about', async () => {
  const text = `[mine](${hub}Acme/private/issues/4)`
  const fail = async () => {
    throw new Error('offline')
  }
  assert.equal(await markMissingLinks(text, session(), fail), text)
  assert.equal(await markMissingLinks(text, session()), text)
  let asked = 0
  const count = async (urls) => ((asked += urls.length), urls)
  assert.equal(await markMissingLinks(text, session(`What is open in ${hub}acme/private?`), count), text)
  assert.equal(asked, 0)
  // A name alone can be one a model made up earlier.
  assert.equal(await markMissingLinks(text, session('Link acme/private'), count), 'mine (link not found)')
})

test('the next model and the synthesis never read a link that leads nowhere', async () => {
  const prompts = []
  const live = async function* ({ prompt }) {
    prompts.push(prompt)
    yield `Try [skills](${hub}no/where).`
  }
  const agent = (handle) => ({ handle, family: handle, accountId: 'x', modelId: handle })
  const signal = new AbortController().signal
  const agents = [agent('A'), agent('B')]
  const s = { ...session(), team: agents }
  const turns = await runRound(s, agents, { live, signal, missing: all })
  assert.equal(turns[0].text, 'Try skills (link not found).')
  assert.doesNotMatch(prompts[1], /no\/where/)
  const version = await synthesize(s, agents[0], live, signal, undefined, undefined, all)
  assert.equal(version.text, 'Try skills (link not found).')
})

test('the server asks only GitHub, and only a 404 counts as missing', async (t) => {
  const asked = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    asked.push(String(url))
    assert.equal(init.method, 'HEAD')
    assert.equal(init.redirect, 'manual')
    if (String(url).includes('down')) throw new Error('timeout')
    const status = String(url).includes('gone') ? 404 : String(url).includes('moved') ? 301 : 429
    return new Response(null, { status })
  })
  const urls = [
    hub + 'a/gone?token=secret#x',
    hub + 'a/moved',
    hub + 'a/busy',
    hub + 'a/down',
    'http://169.254.169.254/gone',
    'https://github.com.example/a/gone',
    'https://github.com@example.com/a/gone',
    'gone',
  ]
  const response = await post(urls)
  assert.deepEqual(await response.json(), { missing: [urls[0]] })
  assert.deepEqual(asked, [hub + 'a/gone', hub + 'a/moved', hub + 'a/busy', hub + 'a/down'])
  assert.equal((await post(urls, '')).status, 401)
  assert.equal((await post(Array(21).fill(hub + 'a/b'))).status, 400)
})
