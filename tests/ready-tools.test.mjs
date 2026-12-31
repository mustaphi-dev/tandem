import test from 'node:test'
import assert from 'node:assert/strict'
import { knownItems, knownTools, readyTools } from '../src/tools.ts'

test('opening the workspace gets the names in connected tools ready, and asks nothing of the others', async (t) => {
  const asked = []
  let up = false
  t.mock.method(globalThis, 'fetch', async (path) => {
    asked.push(path)
    if (!up) throw new TypeError('Failed to fetch')
    if (path === '/api/tools')
      return Response.json({ github: { connected: true, name: 'ada' }, notion: { connected: false, name: '' } })
    return Response.json({ items: [{ id: 'ada/app', name: 'app' }] })
  })
  await readyTools()
  assert.equal(knownTools(), undefined, 'without an answer the menu asks again when it opens')
  up = true
  await readyTools()
  assert.deepEqual(asked.slice(1), ['/api/tools', '/api/tools/github/items'])
  assert.equal(knownTools().github.connected, true)
  assert.deepEqual(knownItems('github', ''), [{ id: 'ada/app', name: 'app' }])
  assert.equal(knownItems('notion', ''), undefined)
})
