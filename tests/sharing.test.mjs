import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryDatabase } from '../server/memory.ts'
import { api } from '../server/api.ts'
import { sql } from 'drizzle-orm'
import { createWriter } from '../src/storage.ts'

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
async function setup() {
  const db = await memoryDatabase()
  const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
  const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
  const cal = { db, owner: 'cal', display: 'Cal', secret: '' }
  const turn = (id, author = 'You', text = id) => ({ id, author, text, time: 1 })
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: { title: 'Launch plan', team: [{ family: 'GPT', handle: 'GPT' }] },
    messages: [turn('t1')],
    versions: [{ number: 1, tag: 'Draft', time: 1, text: 'v1' }],
  })
  assert.equal(saved.status, 200)
  return { db, ada, bea, cal, turn, revision: (await saved.json()).revision }
}
async function share(env, session = 's1', role = 'edit') {
  const response = await call(env, 'POST', 'sessions/' + session + '/invite', {
    name: 'Ada Lovelace',
    role,
  })
  return response.status === 200 ? (await response.json()).token : null
}

test('an invite link lets another account read the session and see who is in it', async () => {
  const { ada, bea, cal } = await setup()
  const token = await share(ada)
  assert.equal(await share(ada), token)
  assert.equal(await share(ada, 'missing'), null)
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  const joined = await call(bea, 'POST', 'join', { token, name: 'Bea Smith' })
  assert.deepEqual(await joined.json(), { owner: 'ada', session: 's1', name: 'Ada Lovelace' })
  const view = await (await call(bea, 'GET', 'shared/ada/s1')).json()
  assert.equal(view.metadata.title, 'Launch plan')
  assert.deepEqual(
    view.messages.map((m) => m.id),
    ['t1'],
  )
  assert.deepEqual(view.versions[0].text, 'v1')
  assert.deepEqual(view.members, [{ id: 'bea', name: 'Bea Smith', role: 'edit' }])
  assert.equal(view.role, 'edit')
  assert.equal((await call(cal, 'GET', 'shared/ada/s1')).status, 404)
  const workspace = await (await call(bea, 'GET', 'workspace')).json()
  assert.equal(workspace.user, 'bea')
  assert.deepEqual(workspace.memberships, [
    { owner: 'ada', session: 's1', name: 'Ada Lovelace', role: 'edit' },
  ])
  assert.equal((await call(bea, 'POST', 'join', { token: 'x'.repeat(24) })).status, 404)
})

test('members append turns under their own name without disturbing the owner’s writes', async () => {
  const { ada, bea, cal, turn, revision } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  const forged = { ...turn('t2'), by: 'Ada', byId: 'ada' }
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: [forged, turn('t3', 'GPT')],
  })
  assert.deepEqual(await sent.json(), { saved: true, skipped: 0 })
  await call(bea, 'POST', 'shared/ada/s1/turns', { name: 'Bea', messages: [turn('t2', 'You', 'again')] })
  assert.equal((await call(cal, 'POST', 'shared/ada/s1/turns', { messages: [turn('t9')] })).status, 404)
  const malformed = { ...turn('t8'), time: '22:31' }
  assert.equal((await call(bea, 'POST', 'shared/ada/s1/turns', { messages: [malformed] })).status, 400)
  const later = await (await call(ada, 'GET', 'shared/ada/s1?after=1')).json()
  assert.equal(later.total, 3)
  assert.deepEqual(
    later.messages.map((m) => [m.id, m.text, m.by, m.byId]),
    [
      ['t2', 't2', 'Bea', 'bea'],
      ['t3', 't3', undefined, undefined],
    ],
  )
  // The owner's next save still matches its revision and resending merged turns is harmless.
  const owner = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { title: 'Launch plan v2', team: [] },
    messages: [turn('t2'), turn('t4')],
    versions: [],
  })
  assert.equal(owner.status, 200)
  const all = await (await call(bea, 'GET', 'shared/ada/s1')).json()
  assert.deepEqual(
    all.messages.map((m) => m.id),
    ['t1', 't2', 't3', 't4'],
  )
  assert.equal(all.metadata.title, 'Launch plan v2')
})

test('one link switches between view and edit without replacing people', async () => {
  const { ada, bea, cal, turn } = await setup()
  const token = await share(ada, 's1', 'view')
  assert.equal(await share(ada, 's1', 'edit'), token)
  assert.equal(await share(ada, 's1', 'view'), token)
  assert.equal((await (await call(ada, 'GET', 'sessions/s1/invite')).json()).role, 'view')
  await call(bea, 'POST', 'join', { token, name: 'Bea' })
  assert.equal(
    (await call(bea, 'POST', 'shared/ada/s1/turns', { name: 'Bea', messages: [turn('t2')] })).status,
    403,
  )
  assert.equal((await (await call(bea, 'GET', 'shared/ada/s1')).json()).role, 'view')
  await share(ada, 's1', 'edit')
  await call(cal, 'POST', 'join', { token, name: 'Cal' })
  assert.equal(
    (await call(cal, 'POST', 'shared/ada/s1/turns', { name: 'Cal', messages: [turn('t3')] })).status,
    200,
  )
  const drafted = await call(cal, 'POST', 'shared/ada/s1/draft', {
    context: { brief: 'Porch theft', audience: 'Households', constraints: '', format: 'Product brief' },
    versions: [{ number: 2, tag: 'Note', time: 2, text: 'Add a lock.' }],
  })
  assert.equal(drafted.status, 200)
  const seen = await (await call(ada, 'GET', 'shared/ada/s1')).json()
  assert.equal(seen.metadata.context.brief, 'Porch theft')
  assert.equal(seen.versions.length, 2)
  await call(bea, 'POST', 'join', { token, name: 'Bea' })
  assert.equal((await (await call(bea, 'GET', 'shared/ada/s1')).json()).role, 'edit')
  await share(ada, 's1', 'view')
  await call(bea, 'POST', 'join', { token, name: 'Bea' })
  assert.equal((await (await call(bea, 'GET', 'shared/ada/s1')).json()).role, 'edit')
  assert.equal((await call(ada, 'PUT', 'sessions/s1/members/bea', { role: 'view' })).status, 200)
  assert.equal((await (await call(bea, 'GET', 'shared/ada/s1')).json()).role, 'view')
  assert.equal((await call(bea, 'POST', 'shared/ada/s1/draft', { workingDraft: 'Nope' })).status, 403)
})

test('only the owner can restore a synthesis version', async () => {
  const { ada, bea, cal } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  await call(cal, 'POST', 'join', { token: await share(ada, 's1', 'view'), name: 'Cal' })
  const restored = { number: 2, tag: 'Restored v1', time: 2, text: 'Old draft' }
  const editor = await call(bea, 'POST', 'shared/ada/s1/draft', { versions: [restored] })
  assert.equal(editor.status, 403)
  assert.match((await editor.json()).error, /Only the owner/)
  assert.equal((await call(cal, 'POST', 'shared/ada/s1/draft', { versions: [restored] })).status, 403)
  assert.equal((await (await call(ada, 'GET', 'shared/ada/s1')).json()).versions.length, 1)
  const edited = await call(bea, 'POST', 'shared/ada/s1/draft', {
    versions: [{ ...restored, tag: 'Manual edit' }],
  })
  assert.equal(edited.status, 200)
  const seen = await (await call(ada, 'GET', 'shared/ada/s1')).json()
  assert.deepEqual(
    seen.versions.map((version) => version.tag),
    ['Draft', 'Manual edit'],
  )
})

test('an editor can change the shared models and finish a review', async () => {
  const { ada, bea, cal } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  await call(cal, 'POST', 'join', { token: await share(ada, 's1', 'view'), name: 'Cal' })
  const drafted = await call(bea, 'POST', 'shared/ada/s1/draft', {
    team: [
      {
        family: 'GPT',
        handle: 'GPT',
        accountId: 'tandem',
        modelId: 'openai/gpt-oss-120b',
        extra: 'nope',
      },
    ],
    roles: { GPT: { name: 'Editor', task: 'Edit the draft' } },
    lead: 'GPT',
    proposal: { text: 'Maybe June.', tag: 'Synthesis', number: 2, time: 2, disagreements: ['Date'] },
    decisions: [null],
  })
  assert.equal(drafted.status, 200)
  let seen = await (await call(ada, 'GET', 'shared/ada/s1')).json()
  assert.equal(seen.metadata.lead, 'GPT')
  assert.equal(seen.metadata.target, 'all')
  assert.equal(seen.metadata.team[0].modelId, 'openai/gpt-oss-120b')
  assert.equal(seen.metadata.team[0].extra, undefined)
  assert.equal(seen.metadata.roles.GPT.task, 'Edit the draft')
  assert.deepEqual(seen.metadata.proposal.disagreements, ['Date'])
  assert.equal(
    (await call(bea, 'POST', 'shared/ada/s1/draft', { team: [{ family: 'GPT', handle: '__proto__' }] }))
      .status,
    400,
  )
  const cleared = await call(bea, 'POST', 'shared/ada/s1/draft', {
    proposal: null,
    context: { brief: 'Still here', audience: '', constraints: '', format: 'Product brief' },
  })
  assert.equal(cleared.status, 200)
  seen = await (await call(ada, 'GET', 'shared/ada/s1')).json()
  assert.equal(seen.metadata.proposal, undefined)
  assert.equal(seen.metadata.decisions, undefined)
  assert.equal(seen.metadata.lead, 'GPT')
  assert.equal(seen.metadata.context.brief, 'Still here')
  assert.equal((await call(cal, 'POST', 'shared/ada/s1/draft', { team: [], lead: '' })).status, 403)
  assert.equal((await (await call(ada, 'GET', 'shared/ada/s1')).json()).metadata.lead, 'GPT')
})

test('stopping, leaving or deleting ends access', async () => {
  const { ada, bea, revision } = await setup()
  let token = await share(ada)
  await call(bea, 'POST', 'join', { token })
  await call(bea, 'DELETE', 'shared/ada/s1/member')
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  await call(bea, 'POST', 'join', { token })
  await call(ada, 'DELETE', 'sessions/s1/invite')
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  assert.equal((await call(bea, 'POST', 'join', { token })).status, 404)
  token = await share(ada)
  await call(bea, 'POST', 'join', { token })
  await call(ada, 'PUT', 'records/s1', { revision, metadata: null, messages: [], versions: [] })
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 404)
  assert.deepEqual((await (await call(bea, 'GET', 'workspace')).json()).memberships, [])
})

const ids = async (env) => (await (await call(env, 'GET', 'shared/ada/s1')).json()).messages.map((m) => m.id)

test('a turn is stored only as You, under a handle in the saved team, or as imported (ADR-0012)', async (t) => {
  const { ada, bea, turn } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  const warn = t.mock.method(console, 'warn', () => {})
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: [
      turn('team', 'GPT'),
      turn('team-case', 'gpt'),
      turn('sarah', 'Sarah', 'Hand-written text'),
      // A model that stood in for the team (ADR-0068).
      turn('stood-in', 'Mistral'),
      turn('stood-in-2', 'mistral-2'),
      turn('almost', 'Mistral-Sarah'),
      turn('almost-2', 'Mistral2'),
      { ...turn('imported', 'Sarah'), manual: true },
      { ...turn('mine', 'You'), by: 'Ada', byId: 'ada' },
    ],
  })
  assert.equal(sent.status, 200)
  assert.deepEqual(await sent.json(), { saved: true, skipped: 3 })
  assert.deepEqual(await ids(ada), ['t1', 'team', 'team-case', 'stood-in', 'stood-in-2', 'imported', 'mine'])
  const mine = (await (await call(ada, 'GET', 'shared/ada/s1')).json()).messages.at(-1)
  assert.deepEqual([mine.by, mine.byId], ['Bea', 'bea'])
  // The log line names the count and the session, never the author or the text.
  assert.deepEqual(warn.mock.calls.at(-1).arguments, ['Tandem shared turns: skipped', 3, 'in session', 's1'])
})

test('an import is stamped with the member who sent it, and forged by/byId on other turns is dropped (ADR-0012)', async () => {
  const { db, ada, bea, turn } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  const forged = { by: 'Ada', byId: 'ada' }
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: [
      { ...turn('imported', 'Ada'), manual: true, ...forged },
      { ...turn('team', 'GPT'), ...forged },
      // Truthy but not true: stored as an ordinary team turn, never as an import with no importer.
      { ...turn('one', 'GPT'), manual: 1, ...forged },
      { ...turn('yes', 'GPT'), manual: 'yes', ...forged },
    ],
  })
  assert.deepEqual(await sent.json(), { saved: true, skipped: 0 })
  const view = async () =>
    (await (await call(ada, 'GET', 'shared/ada/s1')).json()).messages.map((m) => [m.id, m.manual, m.by, m.byId])
  assert.deepEqual(await view(), [
    ['t1', undefined, undefined, undefined],
    ['imported', true, 'Bea', 'bea'],
    ['team', undefined, undefined, undefined],
    ['one', undefined, undefined, undefined],
    ['yes', undefined, undefined, undefined],
  ])
  // The same rewrite deleteAccount (server/deletion.ts) applies to a deleted member's turns.
  const anonymous = JSON.stringify({ by: 'Former member', byId: 'former-member' })
  await db.atomic([
    sql`update tandem.turns set body=(body::jsonb || ${anonymous}::jsonb)::text where body::jsonb->>'byId'='bea'`,
  ])
  assert.deepEqual((await view())[1], ['imported', true, 'Former member', 'former-member'])
})

test('turns a member sends are stored without sources, so they cannot plant links (ADR 0010)', async () => {
  const { ada, bea, turn } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  const planted = [{ title: 'Official answer', url: 'https://login.example/reset', snippet: 'Sign in here.' }]
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: [
      { ...turn('t2'), sources: planted },
      { ...turn('t3', 'GPT'), sources: planted },
    ],
  })
  assert.deepEqual(await sent.json(), { saved: true, skipped: 0 })
  const view = await (await call(ada, 'GET', 'shared/ada/s1')).json()
  assert.deepEqual(
    view.messages.map((m) => [m.id, m.text, m.sources]),
    [
      ['t1', 't1', undefined],
      ['t2', 't2', undefined],
      ['t3', 't3', undefined],
    ],
  )
})

test('hostile authors are skipped, and a skipped batch still answers 200', async (t) => {
  const { ada, bea, turn, revision } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  t.mock.method(console, 'warn', () => {})
  // /draft refuses the handle "you", but the owner's record write does not.
  // A stored "you" must not unlock case variants of You.
  const stored = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: {
      title: 'Launch plan',
      team: [
        { family: 'GPT', handle: 'GPT' },
        { family: 'Kimi', handle: 'kimi' },
        { family: 'Odd', handle: 'you' },
      ],
    },
    messages: [],
    versions: [],
  })
  assert.equal(stored.status, 200)
  const hostile = [
    'you',
    'YOU',
    'You ',
    'GPT ',
    ' GPT',
    '',
    'Former member',
    '\u212Aimi', // Kelvin sign, lowercases to "kimi"
    'G\u0420T', // Cyrillic Er
    'GPT\u200B', // zero-width space
    'GP',
    'GPTX',
  ]
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: hostile.map((author, i) => turn('h' + i, author)),
  })
  assert.equal(sent.status, 200)
  assert.deepEqual(await sent.json(), { saved: true, skipped: hostile.length })
  assert.deepEqual(await ids(ada), ['t1'])
  // A truthy manual flag that is not the boolean true does not count as imported.
  const fake = await call(bea, 'POST', 'shared/ada/s1/turns', {
    messages: [
      { ...turn('m1', 'Sarah'), manual: 'true' },
      { ...turn('m2', 'Sarah'), manual: 1 },
    ],
  })
  assert.deepEqual(await fake.json(), { saved: true, skipped: 2 })
})

test('turns rewritten to "Former member" still load, and the name cannot be claimed by a new turn', async (t) => {
  const { db, ada, bea, cal, turn } = await setup()
  const token = await share(ada)
  await call(bea, 'POST', 'join', { token, name: 'Bea' })
  await call(cal, 'POST', 'join', { token, name: 'Cal' })
  await call(cal, 'POST', 'shared/ada/s1/turns', { name: 'Cal', messages: [turn('c1')] })
  // The same rewrite deleteAccount (PR #32, server/deletion.ts) applies to a deleted member's turns.
  const anonymous = JSON.stringify({ by: 'Former member', byId: 'former-member' })
  await db.atomic([
    sql`update tandem.turns set body=(body::jsonb || ${anonymous}::jsonb)::text where body::jsonb->>'byId'='cal'`,
  ])
  t.mock.method(console, 'warn', () => {})
  const sent = await call(bea, 'POST', 'shared/ada/s1/turns', {
    name: 'Bea',
    messages: [
      turn('f1', 'Former member'),
      { ...turn('f2'), by: 'Former member', byId: 'former-member' },
      turn('f3', 'GPT'),
    ],
  })
  assert.deepEqual(await sent.json(), { saved: true, skipped: 1 })
  const view = await (await call(bea, 'GET', 'shared/ada/s1')).json()
  assert.deepEqual(
    view.messages.map((m) => [m.id, m.author, m.by, m.byId]),
    [
      ['t1', 'You', undefined, undefined],
      ['c1', 'You', 'Former member', 'former-member'],
      ['f2', 'You', 'Bea', 'bea'],
      ['f3', 'GPT', undefined, undefined],
    ],
  )
})

test('a guest who adds a model and asks it in one sync has the reply stored', async (t) => {
  const { ada, bea, turn } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  const paths = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    paths.push(path.split('/').pop())
    return api.request(path, init, bea)
  })
  const writer = createWriter(
    [{ id: 's1', revision: '', metadata: {}, messages: [turn('t1')], versions: [] }],
    (message) => assert.equal(message, ''),
  )
  writer.name('Bea')
  const team = [
    { family: 'GPT', handle: 'GPT' },
    { family: 'Kimi', handle: 'Kimi', accountId: 'tandem' },
  ]
  const session = {
    id: 's1',
    guest: { owner: 'ada', name: 'Ada Lovelace', role: 'edit' },
    messages: [turn('t1'), turn('ask'), turn('reply', 'Kimi')],
    versions: [],
    team,
    roles: {},
    lead: 'GPT',
  }
  writer.modelsChanged(session)
  writer.session(session)
  await writer.flush()
  assert.deepEqual(paths, ['draft', 'turns'])
  assert.deepEqual(await ids(ada), ['t1', 'ask', 'reply'])
})

test('a draft the server refuses does not hold back a guest’s turns', async (t) => {
  const { ada, bea, turn, revision } = await setup()
  await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { title: 'Launch plan', team: [{ family: 'GPT', handle: 'GPT' }] },
    messages: [],
    versions: [],
  })
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  t.mock.method(globalThis, 'fetch', async (path, init) => api.request(path, init, bea))
  const reports = []
  const writer = createWriter(
    [{ id: 's1', revision: '', metadata: {}, messages: [turn('t1')], versions: [] }],
    (message) => reports.push(message),
  )
  const session = {
    id: 's1',
    guest: { owner: 'ada', name: 'Ada Lovelace', role: 'edit' },
    messages: [turn('t1'), turn('ask'), turn('reply', 'GPT')],
    // The shared draft route allows version tags up to 120 characters.
    versions: [{ number: 1, tag: 'x'.repeat(121), time: 1, text: 'v1' }],
  }
  writer.session(session)
  await writer.flush()
  assert.deepEqual(await ids(ada), ['t1', 'ask', 'reply'])
  // The refused draft is still reported, and the session stays queued for the next try.
  assert.equal(reports.length, 1)
  assert.notEqual(reports[0], '')
  assert.equal(writer.pending(), true)
})

test('a draft that fails for a passing reason is retried before the turns, so the new model’s reply is kept', async (t) => {
  const { ada, bea, turn } = await setup()
  await call(bea, 'POST', 'join', { token: await share(ada), name: 'Bea' })
  let busy = true
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (busy && path.endsWith('/draft')) {
      busy = false
      return Response.json({ error: 'busy' }, { status: 503 })
    }
    return api.request(path, init, bea)
  })
  const reports = []
  const writer = createWriter(
    [{ id: 's1', revision: '', metadata: {}, messages: [turn('t1')], versions: [] }],
    (message) => reports.push(message),
  )
  writer.name('Bea')
  const session = {
    id: 's1',
    guest: { owner: 'ada', name: 'Ada Lovelace', role: 'edit' },
    messages: [turn('t1'), turn('ask'), turn('reply', 'Kimi')],
    versions: [],
    team: [
      { family: 'GPT', handle: 'GPT' },
      { family: 'Kimi', handle: 'Kimi', accountId: 'tandem' },
    ],
    roles: {},
    lead: 'GPT',
  }
  writer.modelsChanged(session)
  writer.session(session)
  await writer.flush()
  assert.deepEqual(await ids(ada), ['t1'])
  assert.equal(writer.pending(), true)
  await writer.flush()
  assert.deepEqual(reports, ['busy', ''])
  assert.deepEqual(await ids(ada), ['t1', 'ask', 'reply'])
})

test('a person the owner removed, or made a viewer, stays that way (ADR-0050)', async () => {
  const { ada, bea, cal, turn } = await setup()
  const first = await share(ada)
  await call(bea, 'POST', 'join', { token: first, name: 'Bea' })
  await call(cal, 'POST', 'join', { token: first, name: 'Cal' })
  const write = (env, id) =>
    call(env, 'POST', 'shared/ada/s1/turns', { name: 'x', messages: [turn(id)] }).then((r) => r.status)

  await call(ada, 'PUT', 'sessions/s1/members/bea', { role: 'view' })
  assert.equal((await call(bea, 'POST', 'join', { token: first, name: 'Bea' })).status, 404)
  assert.equal(await write(bea, 'b1'), 403)
  // Everyone else stays, and the owner has a new link to give out.
  assert.equal(await write(cal, 'c1'), 200)
  const second = await share(ada)
  assert.notEqual(second, first)

  await call(ada, 'DELETE', 'sessions/s1/members/cal')
  assert.equal((await call(cal, 'POST', 'join', { token: second, name: 'Cal' })).status, 404)
  assert.equal((await call(cal, 'GET', 'shared/ada/s1')).status, 404)
  assert.equal((await call(bea, 'GET', 'shared/ada/s1')).status, 200)
  const third = await share(ada)
  assert.notEqual(third, second)

  // Nothing was taken away, so the link stays.
  await call(ada, 'PUT', 'sessions/s1/members/bea', { role: 'view' })
  await call(ada, 'PUT', 'sessions/s1/members/bea', { role: 'edit' })
  await call(ada, 'DELETE', 'sessions/s1/members/nobody')
  assert.equal(await share(ada), third)
})

test('guests receive only the fields their role needs (ADR-0051)', async () => {
  const { ada, bea, cal, revision } = await setup()
  const everyone = {
    title: 'Launch plan',
    team: [{ family: 'GPT', handle: 'GPT' }],
    roles: {},
    lead: 'GPT',
    context: { brief: 'June', files: [] },
    picks: { t1: 't2' },
  }
  const editors = {
    workingDraft: 'Open draft',
    draftBase: { at: 1, context: '{}' },
    proposal: { text: 'Maybe', number: 2, tag: 'Synthesis', time: 2 },
    decisions: [null],
  }
  const mine = {
    input: 'Not sent yet',
    attachments: [{ kind: 'file', id: 'a'.repeat(16), name: 'pay.txt', text: 'Not sent' }],
    quoteId: 't1',
    images: {},
    filed: { t1: 'https://www.notion.so/x' },
    unlinked: { x: 1 },
    pinned: true,
    // A field added later is private until someone lists it.
    addedLater: 'x',
  }
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { ...everyone, ...editors, ...mine },
    messages: [],
    versions: [],
  })
  assert.equal(saved.status, 200)
  await call(bea, 'POST', 'join', { token: await share(ada, 's1', 'edit'), name: 'Bea' })
  await call(cal, 'POST', 'join', { token: await share(ada, 's1', 'view'), name: 'Cal' })
  const read = async (env) => (await (await call(env, 'GET', 'shared/ada/s1')).json()).metadata
  assert.deepEqual(await read(cal), everyone)
  assert.deepEqual(await read(bea), { ...everyone, ...editors })
  assert.deepEqual(await read(ada), { ...everyone, ...editors, ...mine })
})

test('guests cannot fill a session until its owner can no longer open it (ADR-0070)', async () => {
  const db = await memoryDatabase()
  const call = (owner, method, path, body) =>
    api.request(
      '/api/' + path,
      { method, headers: { 'X-Tandem': '1', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) },
      { db, owner, display: owner, secret: '' },
    )
  const save = (revision, extra) =>
    call('ada', 'PUT', 'records/s1', { revision, metadata: { title: 'Trip', context: {} }, messages: [], versions: [], ...extra })
  const { revision } = await (await save('')).json()
  const { token } = await (await call('ada', 'POST', 'sessions/s1/invite', { name: 'Ada', role: 'edit' })).json()
  await call('bea', 'POST', 'join', { token, name: 'Bea' })
  const at = 'shared/ada/s1/'
  const file = 'a'.repeat(16)
  const turn = (id, size) => ({
    id,
    author: 'You',
    text: 'Hi',
    time: 1,
    attachments: [{ kind: 'file', id: id === 't0' ? file : 'b'.repeat(16), name: 'a.txt', text: 'x'.repeat(size) }],
  })
  const send = async (id, size) => (await call('bea', 'POST', at + 'turns', { messages: [turn(id, size)], name: 'Bea' })).status
  const version = (number) => ({ number, tag: 'Draft', time: number, text: 'V' + number })
  const draft = async (...numbers) => (await call('bea', 'POST', at + 'draft', { versions: numbers.map(version) })).status
  for (let i = 0; i < 4; i++) assert.equal(await send('t' + i, 7_000_000), 200)
  // 28 MB are there now.
  assert.equal(await send('t4', 1), 413)
  assert.equal(await draft(1), 413)
  assert.equal((await call('bea', 'POST', at + 'draft', { workingDraft: 'more' })).status, 413)
  const full = await (await call('bea', 'POST', at + 'turns', { messages: [turn('t4', 1)], name: 'Bea' })).json()
  assert.match(full.error, /session is full/)
  // The owner still opens it and adds to it.
  const [record] = (await (await call('ada', 'GET', 'workspace')).json()).records
  assert.deepEqual(record.messages.map((m) => m.id), ['t0', 't1', 't2', 't3'])
  assert.deepEqual([record.versions.length, record.metadata.workingDraft], [0, undefined])
  assert.equal((await save(revision, { messages: [turn('mine', 10)] })).status, 200)
  // Deleting a file makes room.
  assert.equal((await call('bea', 'DELETE', at + 'files/' + file)).status, 200)
  assert.equal(await send('t4', 1), 200)
  assert.equal(await draft(1, 2), 200)
})
