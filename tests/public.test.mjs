import assert from 'node:assert/strict'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { api } from '../server/api.ts'
import { deleteAccount } from '../server/deletion.ts'
import { writeRecord } from '../server/database.ts'
import { deleteVersion } from '../server/files.ts'
import { memoryDatabase } from '../server/memory.ts'
import { publish as store } from '../server/public.ts'
import { createApiHandler } from '../server/runtime.ts'

const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }
const call = (env, method, path, body) =>
  api.request('/api/' + path, { method, headers, body: body && JSON.stringify(body) }, env)
async function setup() {
  const db = await memoryDatabase()
  const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
  const model = { live: true, family: 'GPT', time: 1 }
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision: '',
    metadata: {
      title: 'Porto trip',
      context: { brief: 'SECRET-BRIEF', files: [{ kind: 'file', name: 'SECRET-FILE', text: 'x' }] },
      workingDraft: 'SECRET-DRAFT',
      accountId: 'SECRET-ACCOUNT',
      picks: { q2: 'r3' },
      comparisons: {
        r2: { agree: [{ point: 'Go in May', names: ['GPT', 'Mistral'] }], differ: [] },
        r3: { agree: [{ point: 'HIDDEN-COMPARISON', names: ['GPT', 'Mistral'] }], differ: [] },
      },
    },
    messages: [
      { id: 'old', author: 'You', text: 'REPLACED-TEXT', time: 1 },
      {
        id: 'q1',
        author: 'You',
        text: 'When?',
        time: 1,
        replaces: ['old'],
        attachments: [{ kind: 'file', id: 'f', name: 'SECRET-CV.pdf', text: 'SECRET-CV-TEXT' }],
      },
      {
        id: 'r1',
        author: 'GPT',
        text: 'May',
        ...model,
        modelId: 'SECRET-MODEL',
        accountId: 'SECRET-ACCOUNT',
      },
      { id: 'r2', author: 'Mistral', text: 'May too', ...model },
      { id: 'q2', author: 'You', text: 'Where?', time: 1, by: 'Bea Smith', byId: 'bea' },
      { id: 'r3', author: 'GPT', text: 'Ribeira', ...model },
      { id: 'r4', author: 'Mistral', text: 'NOT-CHOSEN', ...model },
      { id: 'r5', author: 'Mistral', text: '', error: 'FAILED-REPLY', ...model },
    ],
    versions: [
      { number: 1, tag: 'Draft', time: 1, text: 'OLD-VERSION' },
      { number: 2, tag: 'Draft', time: 2, text: '# Plan' },
    ],
  })
  assert.equal(saved.status, 200)
  // Nobody is signed in, and asking who they are must not be needed.
  const visit = createApiHandler({
    hosted: true,
    secret: () => '',
    connect: async () => db,
    identify: async () => {
      throw new Error('asked who the reader is')
    },
  })
  const open = (token, method = 'GET', body) =>
    visit(
      new Request('https://tandem.test/api/public/' + token, {
        method,
        headers,
        body: body && JSON.stringify(body),
      }),
    )
  const publish = async () =>
    (await call(ada, 'POST', 'sessions/s1/public', { name: 'Ada Okafor' })).json()
  return { db, ada, open, publish, revision: (await saved.json()).revision }
}

test('a public page shows the chat and the saved synthesis, and nothing private', async () => {
  const { ada, open, publish } = await setup()
  assert.deepEqual(await (await call(ada, 'GET', 'sessions/s1/public')).json(), { token: null })
  const { token } = await publish()
  assert.match(token, /^[\w-]{24}$/)
  const response = await open(token)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('x-robots-tag'), /noindex/)
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  const text = await response.text()
  assert.doesNotMatch(
    text,
    /SECRET|REPLACED|NOT-CHOSEN|HIDDEN|OLD-VERSION|FAILED|Okafor|Smith|"ada"|"bea"/,
  )
  const page = JSON.parse(text)
  assert.equal(page.synthesis, '# Plan')
  assert.deepEqual(
    page.messages.map((m) => [m.author, m.text]),
    [
      ['Ada', 'When?'],
      ['GPT', 'May'],
      ['Mistral', 'May too'],
      ['Bea', 'Where?'],
      ['GPT', 'Ribeira'],
    ],
  )
  assert.equal(page.messages[0].files, 1)
  assert.equal(page.comparisons[2].agree[0].point, 'Go in May')
})
test('later messages stay private until the owner updates the page', async () => {
  const { db, open, publish } = await setup()
  const { token } = await publish()
  await db.atomic([
    sql`insert into tandem.turns(owner,session,id,body) values ('ada','s1','new',${JSON.stringify({ id: 'new', author: 'You', text: 'LATER', time: 2 })})`,
  ])
  assert.doesNotMatch(await (await open(token)).text(), /LATER/)
  assert.equal((await publish()).token, token)
  assert.match(await (await open(token)).text(), /LATER/)
})
test('only the owner can publish, and turning it off or deleting the session ends the link', async () => {
  const { db, ada, open, publish, revision } = await setup()
  const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
  assert.equal((await call(bea, 'POST', 'sessions/s1/public', { name: 'Bea' })).status, 404)
  const { token } = await publish()
  await call(bea, 'DELETE', 'sessions/s1/public')
  assert.equal((await open(token)).status, 200)
  await call(ada, 'DELETE', 'sessions/s1/public')
  assert.equal((await open(token)).status, 404)
  const again = await publish()
  assert.notEqual(again.token, token)
  const removed = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: null,
    messages: [],
    versions: [],
  })
  assert.equal(removed.status, 200)
  assert.equal((await open(again.token)).status, 404)
})
test('a collaborator who deletes their account takes their words off the public page', async () => {
  const { db, open, publish } = await setup()
  const { token } = await publish()
  const admin = {
    getUser: async () => ({ data: null, error: { status: 404, code: 'USER_NOT_FOUND' } }),
    deleteUser: async () => ({ error: null }),
  }
  await deleteAccount(db, 'bea', admin)
  assert.equal((await open(token)).status, 404)
})
test('someone who deletes their account while the owner publishes is not named on the page', async () => {
  const { db, open, publish } = await setup()
  const admin = {
    getUser: async () => ({ data: null, error: { status: 404, code: 'USER_NOT_FOUND' } }),
    deleteUser: async () => ({ error: null }),
  }
  const atomic = db.atomic
  let gone = false
  db.atomic = async (queries) => {
    const results = await atomic(queries)
    // The account goes after publishing has read the messages and before it stores the page.
    if (!gone && queries.length === 3) {
      gone = true
      await deleteAccount(db, 'bea', admin)
    }
    return results
  }
  const { token } = await publish()
  assert.equal(gone, true)
  const text = await (await open(token)).text()
  assert.match(text, /Where\?/)
  assert.doesNotMatch(text, /Bea/)
})
test('a message that arrives while the owner publishes does not stop it', async () => {
  const { db, open, publish } = await setup()
  const atomic = db.atomic
  let reads = 0
  db.atomic = async (queries) => {
    const results = await atomic(queries)
    if (queries.length === 3)
      await atomic([
        sql`insert into tandem.turns(owner,session,id,body) values ('ada','s1',${'late' + ++reads},${JSON.stringify({ id: 'late' + reads, author: 'You', text: 'LATER', time: 2 })})`,
      ])
    return results
  }
  const { token } = await publish()
  assert.equal(reads, 1)
  assert.doesNotMatch(await (await open(token)).text(), /LATER/)
})
test('a synthesis whose versions change while it is published follows the change', async () => {
  const versions = [{ number: 1, tag: 'Draft', time: 1, text: 'FIRST' }]
  const during = async (change) => {
    const db = await memoryDatabase()
    const record = { revision: '', metadata: { title: 'Trip' }, messages: [], versions }
    const { revision } = await writeRecord(db, 'ada', 's', record)
    const atomic = db.atomic
    let changed = false
    db.atomic = async (queries) => {
      const results = await atomic(queries)
      // After publishing has read the versions and before it stores the page.
      if (!changed && queries.length === 3) {
        changed = true
        await change({ ...db, atomic }, revision)
      }
      return results
    }
    const page = await store(db, 'ada', 's', 'Ada', 'document')
    assert.equal(changed, true)
    return [page, (await atomic([sql`select body from tandem.public_documents`]))[0]]
  }
  // Without a version, no button is left to turn the page off (ADR-0039).
  assert.deepEqual(await during((db) => deleteVersion(db, 'ada', 's', 1)), [null, []])
  const [, [row]] = await during((db, revision) =>
    writeRecord(db, 'ada', 's', {
      revision,
      metadata: { title: 'Trip' },
      messages: [],
      versions: [{ number: 2, tag: 'Draft', time: 2, text: 'SECOND' }],
    }),
  )
  assert.equal(JSON.parse(row.body).synthesis, 'SECOND')
})
test('anyone can report a page, within limits, and nothing else is open without signing in', async () => {
  const { db, open, publish } = await setup()
  const { token } = await publish()
  const report = { reason: 'personal', detail: 'My address' }
  assert.equal((await open(token + '/report', 'POST', report)).status, 200)
  assert.equal((await open(token + '/report', 'POST', { reason: 'spam' })).status, 400)
  for (let i = 0; i < 55; i++) await open(token + '/report', 'POST', report)
  const [[row]] = await db.atomic([sql`select reports from tandem.public_pages`])
  const saved = JSON.parse(row.reports)
  assert.equal(saved.length, 50)
  assert.equal(saved[0].detail, 'My address')
  assert.equal((await open(token, 'DELETE')).status, 404)
  assert.equal((await open('x'.repeat(24))).status, 404)
  // Any other address still goes through sign-in, which fails here.
  assert.equal((await open(token + '/other')).status, 503)
})

const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
test('a published synthesis shows only itself and its own images, until it is turned off', async () => {
  const { db, ada, open, revision } = await setup()
  const used = 'a'.repeat(16)
  const other = 'b'.repeat(16)
  const path = 'sessions/s1/document'
  const saved = await call(ada, 'PUT', 'records/s1', {
    revision,
    metadata: { title: 'Porto trip', images: { [used]: '', [other]: '' } },
    uploads: { [used]: pixel, [other]: pixel },
    messages: [],
    versions: [
      { number: 3, tag: 'Synthesis · @GPT', time: 3, text: 'AI-DRAFT' },
      { number: 4, tag: 'Manual edit', time: 4, text: `# Plan\n\n![Map](images/${used})` },
    ],
  })
  assert.equal(saved.status, 200)
  const chat = await (await call(ada, 'POST', 'sessions/s1/public', { name: 'Ada Okafor' })).json()
  const { token } = await (await call(ada, 'POST', path, { name: 'Ada Okafor' })).json()
  assert.notEqual(token, chat.token)
  const text = await (await open(token)).text()
  assert.doesNotMatch(text, /SECRET|When\?|May|Ribeira|OLD-VERSION|AI-DRAFT|Okafor|"ada"/)
  const page = JSON.parse(text)
  assert.deepEqual(page.messages, [])
  // A model wrote an earlier version, so the page keeps the label.
  assert.deepEqual(page.document, { ai: true, images: [used] })
  const image = await open(token + '/images/' + used)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/png')
  // Not in the published text, or asked for through the other link.
  assert.equal((await open(token + '/images/' + other)).status, 404)
  assert.equal((await open(chat.token + '/images/' + used)).status, 404)
  assert.equal((await open(token + '/images/' + used, 'POST', {})).status, 404)
  assert.equal((await open(token + '/report', 'POST', { reason: 'other' })).status, 200)
  const [[row]] = await db.atomic([sql`select reports from tandem.public_documents`])
  assert.equal(JSON.parse(row.reports).length, 1)
  // The two links are turned off separately.
  await call(ada, 'DELETE', path)
  assert.equal((await open(token)).status, 404)
  assert.equal((await open(token + '/images/' + used)).status, 404)
  assert.equal((await open(chat.token)).status, 200)
})
test('only the owner can publish a synthesis, and deleting the session ends its link', async () => {
  const { db, ada, open, revision } = await setup()
  const bea = { ...ada, owner: 'bea' }
  assert.equal((await call(bea, 'POST', 'sessions/s1/document', { name: 'Bea' })).status, 404)
  const { token } = await (await call(ada, 'POST', 'sessions/s1/document', { name: 'Ada' })).json()
  assert.deepEqual(await (await call(bea, 'GET', 'sessions/s1/document')).json(), { token: null })
  await call(bea, 'DELETE', 'sessions/s1/document')
  assert.equal((await open(token)).status, 200)
  await call(ada, 'PUT', 'records/s1', { revision, metadata: null, messages: [], versions: [] })
  assert.equal((await open(token)).status, 404)
  assert.equal((await db.atomic([sql`select 1 from tandem.public_documents`]))[0].length, 0)
})
test('a session with nothing saved in its synthesis cannot be published', async () => {
  const { ada } = await setup()
  await call(ada, 'PUT', 'records/s2', {
    revision: '',
    metadata: { title: 'Empty' },
    messages: [{ id: 'q', author: 'You', text: 'Hi', time: 1 }],
    versions: [],
  })
  assert.equal((await call(ada, 'POST', 'sessions/s2/document', { name: 'Ada' })).status, 404)
})
