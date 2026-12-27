import test from 'node:test'
import assert from 'node:assert/strict'
import { accountName } from '../src/openrouter.ts'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'

test('new OpenRouter accounts get a unique default name', () => {
  const named = (...names) => names.map((name) => ({ name }))
  assert.equal(accountName(named('Tandem')), 'OpenRouter')
  assert.equal(accountName(named('Tandem', 'OpenRouter')), 'OpenRouter 2')
  assert.equal(accountName(named('openrouter', 'OPENROUTER 2')), 'OpenRouter 3')
  assert.equal(accountName(named('OpenRouter 2')), 'OpenRouter')
})

test('sign-in returns to the public address, not the internal one the server is called on', async () => {
  const env = {
    db: await memoryDatabase(),
    owner: 'ada',
    display: 'Ada',
    secret: Buffer.alloc(32, 1).toString('base64'),
  }
  const start = (headers) =>
    api.request(
      'http://internal.local:3000/api/oauth/start',
      {
        method: 'POST',
        headers: { 'X-Tandem': '1', 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ id: 'work' }),
      },
      env,
    )
  const res = await start({ Origin: 'https://tandem.example', 'Sec-Fetch-Site': 'same-origin' })
  const url = new URL((await res.json()).url)
  assert.equal(url.searchParams.get('callback_url'), 'https://tandem.example/api/oauth/callback')
  // Another site cannot choose the address.
  const other = { Origin: 'https://evil.example' }
  assert.equal((await start({ ...other, 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  assert.equal((await start(other)).status, 403)
})

test('sign-in is refused before OpenRouter issues a key that could not be stored', async () => {
  const db = await memoryDatabase()
  const start = (secret) =>
    api.request(
      '/api/oauth/start',
      {
        method: 'POST',
        headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'work' }),
      },
      { db, owner: 'ada', display: 'Ada', secret },
    )
  const good = Buffer.alloc(32, 1).toString('base64')
  // The last one is a command copied over the key on the clipboard.
  for (const bad of ['', 'short', good.slice(4), 'pbpaste | aws amplifygen3 var set TANDEM_KEY'])
    assert.equal((await start(bad)).status, 503)
  assert.equal((await start(good)).status, 200)
})
