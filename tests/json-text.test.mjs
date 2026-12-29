import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import { api } from '../server/api.ts'
import { appendTurns, invite, join, saveDraft } from '../server/sharing.ts'

// Postgres refuses these escapes when it parses JSON, so each one used to fail the whole save.
const bad = { NUL: 'a\0b', 'lone high surrogate': 'a\ud800b', 'lone low surrogate': 'a\udc00b' }
const emoji = 'ok \u{1F600} and \\u0000 typed as text'

async function setup() {
  const db = await memoryDatabase()
  const saved = await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Plan' },
    messages: [],
    versions: [],
  })
  assert.ok(saved)
  const token = saved.revision
  const read = async (table) => {
    const [rows] = await db.atomic([
      sql`select body from ${sql.raw('tandem.' + table)} where owner='ada' and session='s1' order by ${sql.raw(table === 'turns' ? 'seq' : 'number')}`,
    ])
    return rows.map((row) => JSON.parse(row.body))
  }
  return { db, token, read }
}

const tags = async (db) => {
  const [rows] = await db.atomic([sql`select tag from tandem.versions order by number`])
  return rows.map((row) => row.tag)
}

for (const [name, text] of Object.entries(bad)) {
  test(`an owner turn holding a ${name} is saved with U+FFFD`, async () => {
    const { db, token, read } = await setup()
    const turn = { id: 't1', author: 'You', text, sources: [{ title: text }] }
    assert.ok(
      await writeRecord(db, 'ada', 's1', {
        revision: token,
        metadata: { title: 'Plan' },
        messages: [turn],
        versions: [],
      }),
    )
    assert.deepEqual(await read('turns'), [
      { ...turn, text: 'a\ufffdb', sources: [{ title: 'a\ufffdb' }] },
    ])
  })

  test(`a version holding a ${name} is saved with U+FFFD`, async () => {
    const { db, token, read } = await setup()
    const version = { number: 1, tag: text, time: 5, text }
    assert.ok(
      await writeRecord(db, 'ada', 's1', {
        revision: token,
        metadata: { title: 'Plan' },
        messages: [],
        versions: [version],
      }),
    )
    assert.deepEqual(await read('versions'), [{ ...version, tag: 'a\ufffdb', text: 'a\ufffdb' }])
    assert.deepEqual(await tags(db), ['a\ufffdb'])
  })

  test(`an editor's draft version holding a ${name} is saved with U+FFFD`, async () => {
    const { db, read } = await setup()
    await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
    // The tag column is bound on its own here, so it needs the same cleaning as the body (#120).
    const version = { number: 1, tag: text, time: 5, text }
    const saved = await saveDraft(db, 'ada', 's1', 'bea', { versions: [version] })
    assert.deepEqual(saved, { versions: [1] })
    assert.deepEqual(await read('versions'), [{ ...version, tag: 'a\ufffdb', text: 'a\ufffdb' }])
    assert.deepEqual(await tags(db), ['a\ufffdb'])
  })

  test(`a guest turn holding a ${name} is saved with U+FFFD`, async () => {
    const { db, read } = await setup()
    await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
    const result = await appendTurns(db, 'ada', 's1', 'bea', 'Bea', [
      { id: 'g1', author: 'You', text },
    ])
    assert.deepEqual(result, { saved: 1, skipped: 0 })
    assert.deepEqual(await read('turns'), [
      { id: 'g1', author: 'You', text: 'a\ufffdb', by: 'Bea', byId: 'bea' },
    ])
  })
}

test('emoji and an escaped backslash round-trip exactly in turns, versions, guest turns and editor versions', async () => {
  const { db, token, read } = await setup()
  const turn = { id: 't1', author: 'You', text: emoji }
  const version = { number: 1, tag: 'Draft', time: 5, text: emoji }
  assert.ok(
    await writeRecord(db, 'ada', 's1', {
      revision: token,
      metadata: { title: 'Plan' },
      messages: [turn],
      versions: [version],
    }),
  )
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  await appendTurns(db, 'ada', 's1', 'bea', 'Bea', [{ id: 'g1', author: 'You', text: emoji }])
  const edited = { ...version, number: 2, time: 6 }
  assert.deepEqual(await saveDraft(db, 'ada', 's1', 'bea', { versions: [edited] }), { versions: [2] })
  assert.deepEqual(await read('versions'), [version, edited])
  assert.deepEqual(await read('turns'), [
    turn,
    { id: 'g1', author: 'You', text: emoji, by: 'Bea', byId: 'bea' },
  ])
})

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
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/abYAAAAASUVORK5CYII='

for (const [name, text] of Object.entries(bad)) {
  test(`a display name holding a ${name} is saved with U+FFFD on invite and join (#115)`, async () => {
    const { db } = await setup()
    const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
    // The sign-in name is the fallback when the body has no name; it is cleaned too.
    const bea = { db, owner: 'bea', display: text, secret: '' }
    const invited = await call(ada, 'POST', 'sessions/s1/invite', { name: text })
    assert.equal(invited.status, 200)
    const { token } = await invited.json()
    const joined = await call(bea, 'POST', 'join', { token })
    assert.equal(joined.status, 200)
    assert.equal((await joined.json()).name, 'a\ufffdb')
    const view = await (await call(bea, 'GET', 'shared/ada/s1')).json()
    assert.deepEqual(view.members, [{ id: 'bea', name: 'a\ufffdb', role: 'edit' }])
  })

  test(`a guest draft save with a version tag holding a ${name} returns 200 (#120)`, async () => {
    const { db, read } = await setup()
    const ada = { db, owner: 'ada', display: 'Ada', secret: '' }
    const bea = { db, owner: 'bea', display: 'Bea', secret: '' }
    const { token } = await (await call(ada, 'POST', 'sessions/s1/invite', { name: 'Bea' })).json()
    assert.equal((await call(bea, 'POST', 'join', { token })).status, 200)
    const version = { number: 1, tag: text, time: 5, text: 'v1' }
    const saved = await call(bea, 'POST', 'shared/ada/s1/draft', { versions: [version] })
    assert.equal(saved.status, 200)
    assert.deepEqual(await read('versions'), [{ ...version, tag: 'a\ufffdb' }])
    assert.deepEqual(await tags(db), ['a\ufffdb'])
  })

  test(`an image id holding a ${name} is dropped, and the save still succeeds (#115)`, async () => {
    const { db, token } = await setup()
    const id = '0123456789abcdef'
    const save = (revision, images, uploads) =>
      writeRecord(db, 'ada', 's1', {
        revision,
        metadata: { title: 'Plan', images },
        uploads,
        messages: [],
        versions: [],
      })
    // The keep list is only parsed when a stored image row exists, so store one first.
    const first = await save(token, { [id]: '' }, { [id]: png })
    assert.ok(first)
    assert.ok(await save(first.revision, { [id]: '', [text]: '' }))
    const [rows] = await db.atomic([sql`select id from tandem.draft_images where owner='ada'`])
    assert.deepEqual(
      rows.map((row) => row.id),
      [id],
    )
  })
}
