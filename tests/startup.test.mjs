import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { build } from 'vite'
import { memoryDatabase } from '../server/memory.ts'
import { createApiHandler } from '../server/runtime.ts'
import { openWorkspace } from '../src/storage.ts'

const request = () => new Request('https://app.example.test/api/workspace')
const options = { hosted: true, secret: () => '' }

test('the production bundle listens even without Amplify, and never serves private data', async (t) => {
  // Exercise the real SSR build. Inlining pg used to break module initialization.
  await mkdir('build', { recursive: true })
  const outDir = await mkdtemp(resolve('build/startup-'))
  t.after(() => rm(outDir, { recursive: true, force: true }))
  await build({ logLevel: 'error', build: { ssr: 'server/node.ts', outDir } })
  const env = process.env
  process.env = { ...env, HOST: '127.0.0.1', PORT: '0' }
  delete process.env.AMPLIFY_BACKEND_URL
  delete process.env.AMPLIFY_BACKEND_BRANCH_ARN
  t.after(() => {
    process.env = env
  })
  const { server } = await import(pathToFileURL(resolve(outDir, 'node.js')))
  t.after(() => server.close())
  if (!server.listening) await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api/workspace'
  const response = await fetch(url)
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('x-tandem-session'), null)
  process.env.AMPLIFY_BACKEND_URL = 'https://backend.example.test'
  const unauthenticated = await fetch(url)
  assert.equal(unauthenticated.status, 401)
  assert.equal(unauthenticated.headers.get('x-tandem-session'), 'ended')
})

test('credential failures are retryable and concurrent retries share the same database', async () => {
  let calls = 0
  const handle = createApiHandler({
    ...options,
    identify: async () => ({ owner: 'alice', display: 'Alice' }),
    connect: async () => {
      if (++calls === 1) throw new Error('private credential details')
      return memoryDatabase()
    },
  })
  const failure = await handle(request())
  assert.equal(failure.status, 503)
  assert.equal(failure.headers.get('retry-after'), '2')
  assert.equal(failure.headers.get('cache-control'), 'no-store')
  assert.doesNotMatch(await failure.text(), /private credential/)
  const results = await Promise.all([handle(request()), handle(request())])
  for (const result of results) {
    assert.equal(result.status, 200)
    assert.equal((await result.json()).user, 'alice')
  }
  assert.equal(calls, 2)
})

test('the initial workspace GET retries once for a transient gateway error', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push([url, init.method])
    return new Response('Bad gateway', { status: 502 })
  })
  await assert.rejects(openWorkspace(), { status: 502 })
  assert.deepEqual(calls, [
    ['/api/workspace', 'GET'],
    ['/api/workspace', 'GET'],
  ])
})

test('a denied workspace read is never replayed', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }))
  await assert.rejects(openWorkspace(), { status: 403 })
  assert.equal(fetch.mock.callCount(), 1)
})

test('an identity outage keeps the session and does not touch the database', async () => {
  let attempts = 0
  const handle = createApiHandler({
    ...options,
    identify: async () => {
      throw new TypeError('unreachable signing keys')
    },
    connect: async () => {
      attempts++
      throw new Error('unexpected connection')
    },
  })
  const response = await handle(request())
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('x-tandem-session'), null)
  assert.equal(attempts, 0)
})
