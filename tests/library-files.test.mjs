import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { savedFiles } from '../core/files.ts'
import { fileRecord, isUntouched, newSession, preferences } from '../src/session.ts'
import { askQuietly, refreshAccount } from '../src/openrouter.ts'

const { defaults } = preferences()

test('a file added on the Files page is its own record, and one entry with its copy in a chat', () => {
  const item = { kind: 'file', id: 'a'.repeat(16), name: 'plan.txt', text: 'The plan' }
  const record = fileRecord(item, defaults)
  assert.equal(record.library, true)
  assert.equal(isUntouched(record), false)
  const chat = newSession(defaults)
  chat.messages = [
    { id: 'm', author: 'You', text: 'Read it', time: 1, attachments: [{ ...item, id: 'b'.repeat(16) }] },
  ]
  const files = savedFiles([chat, record])
  assert.equal(files.length, 1)
  assert.equal(files[0].length, 2)
  const photo = fileRecord({ kind: 'image', id: 'c'.repeat(16), name: 'Photo' }, defaults, 'data:x')
  assert.equal(savedFiles([photo]).length, 1)
  assert.equal(photo.images['c'.repeat(16)], 'data:x')
})

test('background calls use an included model, and the own account only once the allowance is used up', async (t) => {
  let status = 200
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = sentBody(options)
    if (url.endsWith('/models')) return Response.json({ data: [{ id: 'amazon/small', name: 'Small' }] })
    calls.push(body.accountId + ' ' + body.model)
    if (body.accountId === 'tandem' && status !== 200) return Response.json({ error: 'No' }, { status })
    const text = JSON.stringify({ choices: [{ delta: { content: 'done' } }] })
    return new Response('data: ' + text + '\n\ndata: [DONE]\n\n')
  })
  await refreshAccount('tandem')
  const own = { accountId: 'mine', modelId: 'anthropic/large' }
  assert.equal(await askQuietly('hi', 'amazon/small', own, 1000), 'done')
  assert.deepEqual(calls.splice(0), ['tandem amazon/small'])
  status = 429
  assert.equal(await askQuietly('hi', 'amazon/small', own, 1000), 'done')
  assert.deepEqual(calls.splice(0), ['tandem amazon/small', 'mine anthropic/large'])
  // Any other failure must not move the cost to the person's own account.
  status = 503
  assert.equal(await askQuietly('hi', 'amazon/small', own, 1000), '')
  assert.deepEqual(calls.splice(0), ['tandem amazon/small'])
})
