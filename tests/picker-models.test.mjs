import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { connectedModels, keepModel } from '../src/library.js'
import { refreshAccount } from '../src/openrouter.ts'

test('the picker offers every model of every connected account, and adds one under a free name', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { accountId } = sentBody(options)
    const id = accountId === 'tandem' ? 'deepseek/deepseek-v3.2' : 'anthropic/claude-opus'
    return Response.json({ data: [{ id, name: 'Model' }] })
  })
  await refreshAccount('tandem')
  await refreshAccount('mine')
  const models = connectedModels([{ id: 'tandem' }, { id: 'mine' }, { id: 'signed-out' }])
  assert.deepEqual(
    models.map((m) => [m.accountId, m.modelId]),
    [
      ['tandem', 'deepseek/deepseek-v3.2'],
      ['mine', 'anthropic/claude-opus'],
    ],
  )
  const library = { team: [], roles: {} }
  // The session still has a Claude that was removed from My models.
  const session = { team: [{ handle: 'Claude', family: 'Claude' }], roles: {} }
  const handle = keepModel(library, session, models[1])
  assert.notEqual(handle, 'Claude')
  assert.equal(library.team[0].accountId, 'mine')
  assert.deepEqual(library.roles[handle], { name: '', task: '' })
})
