import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.ts'
import { memoryDatabase } from '../server/memory.ts'

test('every method that can carry a body stops at the size limit', async () => {
  const env = { db: await memoryDatabase(), owner: 'ada', display: 'Ada', secret: '' }
  const part = new Uint8Array(1024 * 1024)
  for (const [method, path] of [
    ['DELETE', '/api/account'],
    ['POST', '/api/join'],
    ['PUT', '/api/records/s1'],
  ]) {
    let read = 0
    // No length is given, as in a chunked request.
    const body = new ReadableStream({
      pull(controller) {
        if (read === 24) return controller.close()
        read++
        controller.enqueue(part)
      },
    })
    const headers = { 'X-Tandem': '1', 'Content-Type': 'application/json' }
    const response = await api.request(path, { method, headers, body, duplex: 'half' }, env)
    assert.ok(response.status >= 400, method)
    assert.ok(read < 12, method + ' read ' + read + ' MB')
  }
})
