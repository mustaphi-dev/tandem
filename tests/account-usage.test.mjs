import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryDatabase } from '../server/memory.ts'
import { usage } from '../server/bedrock.ts'
import { accountHistory, countTokens, recordAccount } from '../server/account-usage.ts'

const reply =
  'data: {"choices":[{"delta":{"content":"The word \\"usage\\" and é"}}]}\n\n' +
  'data: {"choices":[{"delta":{"content":""}}],"usage":{"total_tokens":1234}}\n\ndata: [DONE]\n\n'
// Split everywhere, including inside a character.
const stream = (size) => {
  const bytes = new TextEncoder().encode(reply)
  return new ReadableStream({
    start(c) {
      for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size))
      c.close()
    },
  })
}

test('a reply passes through unchanged and its total is counted once', async () => {
  for (const size of [1, 7, 10000]) {
    const totals = []
    const body = countTokens(stream(size), async (n) => void totals.push(n))
    assert.equal(await new Response(body).text(), reply)
    assert.deepEqual(totals, [1234])
  }
})

test('a failed count does not break the reply', async (t) => {
  t.mock.method(console, 'error', () => {})
  const body = countTokens(stream(10000), async () => {
    throw Error('database is down')
  })
  assert.equal(await new Response(body).text(), reply)
})

test('own accounts add up per day and leave the included allowance alone', async () => {
  const db = await memoryDatabase()
  await recordAccount(db, 'ada', 'mine', 100)
  await recordAccount(db, 'ada', 'mine', 50)
  await recordAccount(db, 'ada', 'second', 7)
  await recordAccount(db, 'bea', 'mine', 900)
  const rows = await accountHistory(db, 'ada')
  assert.deepEqual(
    rows.map((r) => [r.account, r.tokens]),
    [
      ['mine', 150],
      ['second', 7],
    ],
  )
  assert.equal((await usage(db, 'ada')).used, 0)
})
