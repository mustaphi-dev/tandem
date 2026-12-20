import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import { appendTurns, invite, join, saveDraft } from '../server/sharing.ts'

// Postgres refuses these escapes when it parses JSON, so each one used to fail the whole save.
const bad = { NUL: 'a\0b', 'lone high surrogate': 'a\ud800b', 'lone low surrogate': 'a\udc00b' }
const emoji = 'ok \u{1F600} and \\u0000 typed as text'

async function setup() {
  const db = await memoryDatabase()
  const token = await writeRecord(db, 'ada', 's1', {
    revision: '',
    metadata: { title: 'Plan' },
    messages: [],
    versions: [],
  })
  assert.ok(token)
  const read = async (table) => {
    const [rows] = await db.atomic([
      sql`select body from ${sql.raw('tandem.' + table)} where owner='ada' and session='s1' order by ${sql.raw(table === 'turns' ? 'seq' : 'number')}`,
    ])
    return rows.map((row) => JSON.parse(row.body))
  }
  return { db, token, read }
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
    const version = { number: 1, tag: 'Draft', time: 5, text }
    assert.ok(
      await writeRecord(db, 'ada', 's1', {
        revision: token,
        metadata: { title: 'Plan' },
        messages: [],
        versions: [version],
      }),
    )
    assert.deepEqual(await read('versions'), [{ ...version, text: 'a\ufffdb' }])
  })

  test(`an editor's draft version holding a ${name} is saved with U+FFFD`, async () => {
    const { db, read } = await setup()
    await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
    const version = { number: 1, tag: 'Draft', time: 5, text }
    assert.equal(await saveDraft(db, 'ada', 's1', 'bea', { versions: [version] }), 'saved')
    assert.deepEqual(await read('versions'), [{ ...version, text: 'a\ufffdb' }])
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
  const edited = { ...version, number: 2 }
  assert.equal(await saveDraft(db, 'ada', 's1', 'bea', { versions: [edited] }), 'saved')
  assert.deepEqual(await read('versions'), [version, edited])
  assert.deepEqual(await read('turns'), [
    turn,
    { id: 'g1', author: 'You', text: emoji, by: 'Bea', byId: 'bea' },
  ])
})
