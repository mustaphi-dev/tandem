import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { memoryDatabase } from '../server/memory.ts'
import { writeRecord } from '../server/database.ts'
import { invite, join, saveDraft } from '../server/sharing.ts'

const dialect = new PgDialect()
const context = { brief: 'Guest brief', audience: '', constraints: '', format: '' }
const version = { number: 2, tag: 'Draft', time: 2, text: 'v2' }

async function setup() {
  const db = await memoryDatabase()
  const owner = { revision: '' }
  owner.save = async (title) => {
    const saved = await writeRecord(db, 'ada', 's1', {
      revision: owner.revision,
      metadata: { title },
      messages: [],
      versions: [],
    })
    assert.ok(saved)
    owner.revision = saved.revision
  }
  await owner.save('Launch plan')
  await join(db, 'bea', 'Bea', await invite(db, 'ada', 's1', 'Ada'))
  const stored = async () => {
    const [[row], versions] = await db.atomic([
      sql`select metadata from tandem.sessions where owner='ada' and id='s1'`,
      sql`select number from tandem.versions where owner='ada' and session='s1' order by number`,
    ])
    return { metadata: JSON.parse(row.metadata), versions: versions.map((v) => v.number) }
  }
  return { db, owner, stored }
}
// Runs `between` right after each of saveDraft's metadata reads, before its write.
function racing(db, between) {
  return {
    ...db,
    atomic: async (queries) => {
      const rows = await db.atomic(queries)
      if (dialect.sqlToQuery(queries[0]).sql.startsWith('select metadata from tandem.sessions'))
        await between()
      return rows
    },
  }
}

test('an owner save between a guest draft read and its write is kept, and the draft still applies', async () => {
  const { db, owner, stored } = await setup()
  let writes = 0
  const raced = racing(db, () => (writes++ ? undefined : owner.save('Renamed by owner')))
  const saved = await saveDraft(raced, 'ada', 's1', 'bea', { context, versions: [version] })
  assert.deepEqual(saved, { versions: [1] })
  const after = await stored()
  assert.equal(after.metadata.title, 'Renamed by owner')
  assert.deepEqual(after.metadata.context, context)
  assert.deepEqual(after.versions, [1])
})

test('a draft save that loses every try throws and writes nothing', async () => {
  const { db, owner, stored } = await setup()
  let writes = 0
  const raced = racing(db, () => owner.save('Owner ' + ++writes))
  await assert.rejects(saveDraft(raced, 'ada', 's1', 'bea', { context, versions: [version] }))
  assert.equal(writes, 3)
  const after = await stored()
  assert.deepEqual(after.metadata, { title: 'Owner 3' })
  assert.deepEqual(after.versions, [])
})
