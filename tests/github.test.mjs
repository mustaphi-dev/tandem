import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { githubFile } from '../server/github.ts'
import { maxText } from '../core/attachments.ts'

const raw = 'https://raw.githubusercontent.com/'
const link = 'https://github.com/octocat/hello.world/blob/main/src/app.ts'
const post = (url, owner = 'tester', origin = 'http://localhost') =>
  api.request(
    '/api/github',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tandem': '1', origin },
      body: JSON.stringify({ url }),
    },
    { owner, db: { atomic: async () => [[]] } },
  )

test('GitHub links become one download from its file host, without the link’s extras', () => {
  assert.deepEqual(githubFile(link + '?token=abc#L10-L20'), {
    download: raw + 'octocat/hello.world/main/src/app.ts',
    name: 'app.ts',
  })
  assert.deepEqual(githubFile('https://github.com/octocat/hello.git/'), {
    download: raw + 'octocat/hello/HEAD/README.md',
    name: 'hello README.md',
  })
  // A branch name can contain a slash.
  assert.equal(
    githubFile('https://github.com/octocat/hello/blob/fix/menu/a%20b.md').download,
    raw + 'octocat/hello/fix/menu/a%20b.md',
  )
  assert.equal(githubFile(raw + 'octocat/hello/main/a.md?token=x').download, raw + 'octocat/hello/main/a.md')
})

test('GitHub reads need a signed-in, same-origin request and a supported link', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('Unexpected request'))
  assert.equal((await post(link, '')).status, 401)
  assert.equal((await post(link, 'tester', 'https://another.example')).status, 403)
  for (const url of [
    'hello',
    link.replace('https', 'http'),
    link.replace('github.com', 'github.com.example'),
    link.replace('github.com', 'someone@github.com'),
    link.replace('github.com', 'github.com:5555'),
    'https://github.com/octocat',
    'https://github.com/octocat/hello/tree/main/src',
    'https://github.com/octocat/hello/issues/1',
    'https://github.com/octocat/hello/blob/main',
    'https://github.com/octocat/hello/blob/main/%E0%A4%A',
  ])
    assert.equal((await post(url)).status, 400, url)
  assert.equal(fetch.mock.callCount(), 0)
})

test('a public file comes back with its name, and nothing identifies the person to GitHub', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, raw + 'octocat/hello.world/main/src/app.ts')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.headers, undefined)
    return new Response('export {}', { headers: { 'content-type': 'text/plain; charset=utf-8' } })
  })
  const response = await post(link)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('X-File-Name'), 'app.ts')
  assert.equal(await response.text(), 'export {}')
})

test('private, missing, unsupported and oversized files are refused in plain words', async (t) => {
  let next
  t.mock.method(globalThis, 'fetch', async () => next)
  const error = async (response, url = link) => {
    next = response
    const result = await post(url)
    assert.equal(result.status, 400)
    return (await result.json()).error
  }
  assert.match(await error(new Response('', { status: 404 })), /isn’t public/)
  assert.match(await error(new Response(null, { status: 302 })), /isn’t public/)
  assert.match(await error(new Response('', { status: 429 })), /busy/)
  assert.match(await error(new Response('x'), link.replace('app.ts', 'app.zip')), /text or code file/)
  assert.match(await error(new Response('x'.repeat(maxText * 4 + 1))), /shorter file/)
})
