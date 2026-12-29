import { beforeEach, afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'
import { missingSettings } from '../server/tools.ts'
import { pageId, settings, toolServices } from './tool-services.mjs'

const real = globalThis.fetch
let services, env
beforeEach(async () => {
  Object.assign(process.env, settings)
  services = toolServices()
  globalThis.fetch = services.handle
  env = {
    db: await memoryDatabase(),
    owner: 'ada',
    display: 'Ada',
    secret: Buffer.alloc(32, 1).toString('base64'),
  }
})
afterEach(() => {
  globalThis.fetch = real
  for (const name of Object.keys(settings)) delete process.env[name]
})
const send = (path, body, method = 'POST', as = env) =>
  api.request(
    'http://internal:3000/api/' + path,
    {
      method,
      headers: {
        'X-Tandem': '1',
        'Content-Type': 'application/json',
        Origin: 'https://tandem.example',
        'Sec-Fetch-Site': 'same-origin',
      },
      body: body && JSON.stringify(body),
    },
    as,
  )
const get = (path, as = env) => api.request('http://internal:3000/api/' + path, {}, as)
const status = async () => (await get('tools')).json()
async function begin(tool) {
  const { url } = await (await send('tools/' + tool + '/start', {})).json()
  return new URL(url)
}
async function link(tool, extra = '') {
  const url = await begin(tool)
  const res = await get('tools/callback?code=good&state=' + url.searchParams.get('state') + extra)
  assert.equal(res.headers.get('location'), '/connected.html#tool-' + tool)
  return url
}
const row = async (tool) =>
  (
    await env.db.atomic([
      sql`select sealed from tandem.accounts where owner='ada' and id=${'tool:' + tool}`,
    ])
  )[0][0]
const error = async (res) => (await res.json()).error

test('only tools with their settings are offered, and none without a usable key', async () => {
  assert.deepEqual(Object.keys(await status()), ['notion', 'github', 'drive'])
  assert.deepEqual(missingSettings(), [])
  process.env.TANDEM_GITHUB_SECRET = ' '
  assert.deepEqual(missingSettings(), ['TANDEM_GITHUB_SECRET'])
  assert.deepEqual(Object.keys(await status()), ['notion', 'drive'])
  process.env.TANDEM_GITHUB_SECRET = settings.TANDEM_GITHUB_SECRET
  delete process.env.TANDEM_NOTION_SECRET
  assert.deepEqual(Object.keys(await status()), ['github', 'drive'])
  assert.equal((await send('tools/notion/start', {})).status, 503)
  assert.deepEqual(await (await get('tools', { ...env, secret: '' })).json(), {})
  assert.equal((await send('tools/slack/start', {})).status, 404)
})

test('Notion: link, find a page, read it without its file signatures, save and disconnect', async () => {
  const url = await link('notion')
  assert.equal(url.origin + url.pathname, 'https://api.notion.com/v1/oauth/authorize')
  assert.equal(url.searchParams.get('redirect_uri'), 'https://tandem.example/api/tools/callback')
  assert.equal(services.seen[0].body.redirect_uri, 'https://tandem.example/api/tools/callback')
  assert.deepEqual((await status()).notion, { connected: true, name: 'Ada’s notes' })
  const { sealed } = await row('notion')
  // Long enough that scrambled bytes can't contain it by chance.
  for (const text of [sealed, Buffer.from(sealed.split('.')[1], 'base64').toString('latin1')])
    assert.ok(!text.includes('access'))

  const { items } = await (await send('tools/notion/items', { query: 'trip' })).json()
  assert.deepEqual(items, [{ id: pageId, name: 'Trip notes' }])
  const file = await send('tools/notion/open', { id: pageId })
  assert.equal(file.headers.get('x-file-name'), 'Trip%20notes.md')
  const text = await file.text()
  assert.match(text, /!\[Map\]\(https:\/\/files\.notion\.so\/map\.png\)/)
  assert.doesNotMatch(text, /Signature|private/)

  const saved = await send('tools/notion/save', { parent: pageId, title: 'Plan', markdown: '# Plan' })
  assert.equal((await saved.json()).url, 'https://www.notion.so/New-1')
  assert.deepEqual(services.seen.at(-1).body.parent, { page_id: pageId })
  assert.equal(
    (await send('tools/notion/save', { parent: '../x', title: 'P', markdown: 'x' })).status,
    400,
  )

  const added = await send('tools/notion/add', { page: pageId, markdown: '- Book hotel' })
  assert.equal((await added.json()).url, 'https://www.notion.so/' + pageId.replaceAll('-', ''))
  assert.deepEqual(services.seen.at(-1).body, {
    type: 'insert_content',
    insert_content: { content: '- Book hotel', position: { type: 'end' } },
    markdown_version: 'v2',
  })
  assert.equal((await send('tools/notion/add', { page: '../x', markdown: 'x' })).status, 400)
  assert.equal((await send('tools/notion/add', { page: pageId, markdown: '' })).status, 400)

  await send('tools/notion', undefined, 'DELETE')
  assert.ok(services.seen.at(-1).url.endsWith('/oauth/revoke'))
  assert.equal(await row('notion'), undefined)
  assert.equal(await error(await send('tools/notion/items', { query: '' })), 'Connect Notion again.')
})

test('GitHub: list repositories and files Tandem can read, and open one', async () => {
  const url = await link('github')
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  assert.ok(services.seen[0].body.code_verifier)
  const { github } = await status()
  assert.deepEqual(github, {
    connected: true,
    name: 'ada',
    manage: 'https://github.com/apps/tandem-test/installations/new',
  })
  assert.equal(
    await error(await send('tools/github/items', { query: '', inside: 'ada/site' })),
    'This repository is empty.',
  )
  const repos = (await (await send('tools/github/items', { query: 'plan' })).json()).items
  assert.deepEqual(repos, [{ id: 'ada/planner', name: 'planner', hint: 'ada' }])
  const files = (await (await send('tools/github/items', { query: '', inside: 'ada/planner' })).json())
    .items
  assert.deepEqual(
    files.map((f) => f.id),
    ['ada/planner/README.md', 'ada/planner/src/a b.ts'],
  )
  assert.equal(await (await send('tools/github/open', { id: files[1].id })).text(), 'export const a = 1')
  // Nothing outside a repository's files can be reached.
  const before = services.seen.length
  for (const id of ['ada/planner/../../user.md', 'ada/../x.md', '//x.md', 'ada/planner/app.exe'])
    assert.equal((await send('tools/github/open', { id })).status, 400, id)
  assert.equal(services.seen.length, before)
  assert.match(
    await error(await send('tools/github/open', { id: 'ada/planner/gone.md' })),
    /can’t open this/,
  )
})

test('Drive: stays connected, for the picked files only', async () => {
  const names = async (inside) =>
    (await (await send('tools/drive/items', { query: '', inside })).json()).items.map((i) => i.name)
  const url = await link('drive', '&picked_file_ids=document-1,deleted-file')
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file')
  assert.equal(url.searchParams.get('trigger_onepick'), 'true')
  assert.equal(url.searchParams.get('access_type'), 'offline')
  assert.equal((await status()).drive.connected, true)
  const doc = await send('tools/drive/open', { id: 'document-1' })
  assert.equal(doc.headers.get('x-file-name'), 'Budget.md')
  assert.match(await doc.text(), /text\/markdown/)
  assert.equal(
    await error(await send('tools/drive/open', { id: 'another-file' })),
    'Choose the file again.',
  )
  // A second pick adds to the list, and only its files are attached straight away.
  await link('drive', '&picked_file_ids=spreadsheet2')
  assert.deepEqual(await names('latest'), ['costs.csv'])
  assert.deepEqual(await names(), ['costs.csv', 'Budget'])
  assert.equal(await (await send('tools/drive/open', { id: 'spreadsheet2' })).text(), 'a,b\n1,2')
  // Renewed without asking the person, and the picked files are still known.
  services.valid.drive = 'changed'
  assert.deepEqual(await names(), ['costs.csv', 'Budget'])
  await send('tools/drive', undefined, 'DELETE')
  const revoked = services.seen.findLast(({ url }) => String(url).includes('revoke'))
  assert.equal(revoked.body.token, services.refresh.drive)
  assert.equal((await status()).drive.connected, false)
  assert.equal(await row('drive'), undefined)
})

test('an expired token is renewed once, and a refused one is forgotten', async () => {
  await link('notion')
  services.valid.notion = 'changed'
  assert.equal((await send('tools/notion/items', { query: '' })).status, 200)
  // The new refresh token was kept, so it can be renewed again.
  services.valid.notion = 'changed again'
  assert.equal((await send('tools/notion/items', { query: '' })).status, 200)
  services.valid.notion = services.refresh.notion = 'revoked'
  assert.equal(await error(await send('tools/notion/items', { query: '' })), 'Connect Notion again.')
  assert.equal((await status()).notion.connected, false)
})

test('a service that is down does not disconnect anyone', async () => {
  await link('notion')
  globalThis.fetch = async () => Response.json({}, { status: 500 })
  assert.equal((await send('tools/notion/items', { query: '' })).status, 502)
  globalThis.fetch = async () => {
    throw new TypeError('network')
  }
  assert.equal((await send('tools/notion/items', { query: '' })).status, 502)
  assert.equal((await status()).notion.connected, true)
  // Nor does an outage just when a token needs renewing.
  services.valid.notion = 'changed'
  globalThis.fetch = (input, init) =>
    String(input).endsWith('/oauth/token')
      ? Promise.resolve(Response.json({}, { status: 503 }))
      : services.handle(input, init)
  assert.equal((await send('tools/notion/items', { query: '' })).status, 502)
  assert.equal((await status()).notion.connected, true)
})

test('a sign-in works once, only for the person who began it', async () => {
  const failed = async (path, as) =>
    assert.equal((await get(path, as)).headers.get('location'), '/connected.html#failed')
  const state = (await begin('notion')).searchParams.get('state')
  await failed('tools/callback?code=good&state=' + state, { ...env, owner: 'eve' })
  await failed('oauth/callback?code=good&state=' + state)
  const other = (await begin('notion')).searchParams.get('state')
  await failed('tools/callback?error=access_denied&state=' + other)
  await failed('tools/callback?code=good&state=' + other)
  await failed('tools/callback?code=good')
  assert.equal(await row('notion'), undefined)
  await link('notion')
  assert.deepEqual((await (await get('tools', { ...env, owner: 'eve' })).json()).notion, {
    connected: false,
    name: '',
  })
})

test('deleting an account cancels its linked tools', async () => {
  await link('notion')
  await link('github')
  const admin = {
    getUser: async () => ({ data: null, error: null }),
    deleteUser: async () => ({ data: null, error: null }),
  }
  await send('account', { confirm: 'delete my account' }, 'DELETE', { ...env, admin })
  const urls = services.seen.map((s) => s.method + ' ' + s.url)
  assert.ok(urls.includes('POST https://api.notion.com/v1/oauth/revoke'))
  assert.ok(urls.includes('DELETE https://api.github.com/applications/g-id/grant'))
  assert.equal(await row('notion'), undefined)
})

const revoked = () => services.seen.filter((s) => /revoke|\/grant$/.test(s.url)).length

test('a tool disconnected while its access is renewed stays disconnected', async () => {
  await link('notion')
  services.valid.notion = 'changed'
  let renewing, release
  const begun = new Promise((resolve) => (renewing = resolve))
  const gate = new Promise((resolve) => (release = resolve))
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith('/oauth/token')) {
      renewing()
      await gate
    }
    return services.handle(input, init)
  }
  const search = send('tools/notion/items', { query: '' })
  await begun
  await send('tools/notion', undefined, 'DELETE')
  release()
  assert.equal(await error(await search), 'Connect Notion again.')
  assert.equal(await row('notion'), undefined)
  // Once for the person's own disconnect, and once for the access that arrived after it.
  assert.equal(revoked(), 2)
})

test('a sign-in that fails after approval is cancelled at the service, unless the tool was linked before', async () => {
  const fail = async (tool) => {
    const url = await begin(tool)
    const res = await get('tools/callback?code=good&state=' + url.searchParams.get('state'))
    assert.equal(res.headers.get('location'), '/connected.html#failed')
  }
  // Google sends no picked files.
  await fail('drive')
  assert.equal(revoked(), 1)
  await link('drive', '&picked_file_ids=document-1')
  await fail('drive')
  assert.equal(revoked(), 1)
  assert.equal((await status()).drive.connected, true)
  // The account name is a detail. Without it the tool still connects.
  globalThis.fetch = (input, init) =>
    String(input).endsWith('api.github.com/user')
      ? Promise.reject(new TypeError('network'))
      : services.handle(input, init)
  await link('github')
  assert.equal((await status()).github.connected, true)
})

test('a file list that GitHub cut short says so', async () => {
  await link('github')
  const list = async () => (await send('tools/github/items', { query: '', inside: 'ada/planner' })).json()
  assert.equal((await list()).partial, undefined)
  globalThis.fetch = async (input, init) => {
    const response = await services.handle(input, init)
    return String(input).includes('/git/trees/')
      ? Response.json({ ...(await response.json()), truncated: true })
      : response
  }
  const { items, partial } = await list()
  assert.deepEqual([items.length, partial], [2, true])
})
