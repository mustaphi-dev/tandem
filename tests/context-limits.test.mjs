import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { isUntouched } from '../src/session.ts'
import { freshSession } from '../src/workspace.js'

const call = (env, method, path, body) =>
  api.request(
    '/api/' + path,
    {
      method,
      headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    },
    env,
  )
const context = (brief) => ({ brief, audience: 'Board', constraints: '', format: 'Memo' })

async function guestOf(brief) {
  const db = await memoryDatabase()
  const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
  const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Plan', context: context(brief), team: [{ family: 'GPT', handle: 'GPT' }] },
    messages: [],
    versions: [],
  })
  assert.equal(saved.status, 200)
  const invite = await (
    await call(ada, 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })
  ).json()
  await call(bea, 'POST', 'join', { token: invite.token, name: 'Bea' })
  const stored = async () => (await (await call(ada, 'GET', 'shared/ada/s1')).json()).metadata
  return { bea, stored }
}

test('an owner brief over 8000 characters does not block a guest’s team change (#75)', async () => {
  const long = 'x'.repeat(9000)
  const { bea, stored } = await guestOf(long)
  const team = [
    { family: 'GPT', handle: 'GPT' },
    { family: 'Kimi', handle: 'Kimi' },
  ]
  const sent = await call(bea, 'POST', 'shared/ada/s1/draft', { context: context(long), team })
  assert.equal(sent.status, 200)
  const metadata = await stored()
  assert.deepEqual(
    metadata.team.map((agent) => agent.handle),
    ['GPT', 'Kimi'],
  )
  assert.equal(metadata.context.brief, long)
})

test('a guest brief at the 8000-character limit saves', async () => {
  const { bea, stored } = await guestOf('short')
  const brief = 'y'.repeat(8000)
  assert.equal((await call(bea, 'POST', 'shared/ada/s1/draft', { context: context(brief) })).status, 200)
  assert.equal((await stored()).context.brief, brief)
})

test('the Context fields stop at the /draft limits', async (t) => {
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { ContextPanel } = await vite.ssrLoadModule('/src/components/Context.tsx')
  const render = (session) =>
    renderToStaticMarkup(
      createElement(ContextPanel, {
        store: {
          activeRole: '',
          session: { id: 's1', title: 'Plan', messages: [], roles: {}, team: [], ...session },
          get upcoming() {
            return this.session
          },
        },
      }),
    )
  const limits = (html) => [...html.matchAll(/maxLength="(\d+)"/gi)].map((match) => match[1])
  // An older session keeps its audience and constraints. A new one has only the note.
  const older = render({ context: { ...context(''), constraints: 'No flights' } })
  assert.deepEqual(limits(older), ['8000', '2000', '4000'])
  assert.match(older, /Board/)
  assert.match(older, /No flights/)
  const fresh = render({ context: freshSession().context })
  assert.deepEqual(limits(fresh), ['8000'])
  assert.doesNotMatch(fresh, /Audience|Constraints|[Pp]roduct/)
})

test('an untouched session stays out of the list, whichever default format it started with', () => {
  assert.ok(isUntouched(freshSession()))
  const before = freshSession()
  before.context.format = 'Product brief'
  assert.ok(isUntouched(before))
  assert.equal(
    isUntouched({ ...before, initialDefaults: { mode: 'Co-create', format: 'Summary' } }),
    false,
  )
})
