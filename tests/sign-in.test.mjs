import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signIn } from '../src/openrouter.ts'

function begin(t, page) {
  const popup = { closed: false, location: { replace() {} }, close: () => (popup.closed = true) }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ url: page + '/start' }))
  globalThis.window = { open: () => popup }
  t.after(() => delete globalThis.window)
  const stop = new AbortController()
  const done = signIn({ start: 'x', result: 'tool-x', page, name: 'Tool', signal: stop.signal })
  return { popup, stop, done }
}

test('closing the window ends the wait', async (t) => {
  const { popup, done } = begin(t, 'https://github.com')
  setTimeout(() => (popup.closed = true), 50)
  await assert.rejects(done, /window was closed/)
})

test('a result sent as the window closes still counts', async (t) => {
  const { popup, done } = begin(t, 'https://github.com')
  setTimeout(() => {
    popup.closed = true
    const channel = new BroadcastChannel('tandem-result')
    setTimeout(() => (channel.postMessage('tool-x'), channel.close()), 700)
  }, 50)
  await done
})

test('Google is only ended by Cancel, because it can report an open window as closed', async (t) => {
  const { popup, stop, done } = begin(t, 'https://accounts.google.com')
  popup.closed = true
  const first = await Promise.race([done, new Promise((r) => setTimeout(r, 1800, 'waiting'))])
  assert.equal(first, 'waiting')
  stop.abort()
  await assert.rejects(done, /cancelled/)
})
