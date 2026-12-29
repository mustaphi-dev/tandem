import test from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { recordAccount } from '../server/account-usage.ts'
import { record, reserve } from '../server/bedrock.ts'
import { memoryDatabase } from '../server/memory.ts'
import { markDeleted } from '../server/tombstone.ts'

test('usage that arrives after an account is deleted is not written', async () => {
  const db = await memoryDatabase()
  const use = async (owner) => {
    await record(db, owner, 5)
    await recordAccount(db, owner, 'mine', 5)
    return reserve(db, owner, 5)
  }
  await markDeleted(db, 'ada', Date.now())
  assert.equal(await use('ada'), null)
  assert.ok(await use('bea'))
  const rows = await db.atomic([
    sql`select owner,tokens::int from tandem.usage`,
    sql`select owner,tokens::int from tandem.account_usage`,
  ])
  assert.deepEqual(rows, [[{ owner: 'bea', tokens: 10 }], [{ owner: 'bea', tokens: 5 }]])
})
