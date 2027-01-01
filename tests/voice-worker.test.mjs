// A recording that was discarded, or a speech worker that is stuck, never costs the person their words (#326).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { recordVoice } from '../src/voice.ts'

const pause = (ms = 20) => new Promise((r) => setTimeout(r, ms))

test('a recording started after a discarded one, during the download, is written', async (t) => {
  // The real worker, with a stand-in for the speech engine: the real one needs files that aren't in git.
  let pushed = 0
  globalThis.standIn = {
    speech: (sound) => sound,
    detect: () => [{ language: 'en', p: 1 }],
    load() {},
    start: () => (pushed = 0),
    push: (sound) => (pushed += sound.length),
    finish: () => 'heard ' + pushed,
  }
  const arrived = Promise.withResolvers()
  const answers = []
  let worker
  const fake = {
    location: { origin: 'http://localhost' },
    addEventListener: (_, fn) => (worker = (data) => fn({ data })),
    postMessage: (message) => answers.push(message),
    fetch: async () => (await arrived.promise, new Response('file')),
  }
  const vite = await createServer({
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
    plugins: [
      {
        name: 'stand-in',
        enforce: 'pre',
        load: (id) =>
          id.endsWith('/src/voice-engine.ts')
            ? 'export const RATE = 16000; export const createEngine = () => globalThis.standIn'
            : undefined,
      },
    ],
  })
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  t.after(() => vite.close())
  await vite.ssrLoadModule('/src/voice.worker.ts')

  void worker({ take: 1, type: 'start', known: ['en'] })
  void worker({ take: 1, type: 'sound', sound: new Float32Array(16000) })
  await pause()
  void worker({ take: 2, type: 'start', known: ['en'] })
  void worker({ take: 2, type: 'sound', sound: new Float32Array(16000) })
  await pause()
  arrived.resolve()
  await pause(100)
  void worker({ take: 2, type: 'sound', sound: new Float32Array(16000) })
  void worker({ take: 2, type: 'stop' })
  await pause(100)
  assert.deepEqual(answers.at(-1), { take: 2, type: 'done', text: 'heard 32000', language: undefined })
  assert.equal(answers.filter((a) => a.type === 'heard').length, 2)
  assert.ok(!answers.some((a) => a.take === 1 && a.type !== 'load'), 'the discarded one says nothing more')
  assert.ok(!answers.some((a) => a.type === 'broken'))
})

test('a speech worker that stops answering ends with a message, and a slow one is waited for', async (t) => {
  const workers = []
  class Worker {
    sent = []
    heard = new Set()
    constructor() {
      workers.push(this)
    }
    postMessage(message) {
      this.sent.push(message)
    }
    addEventListener(name, fn) {
      if (name === 'message') this.heard.add(fn)
    }
    removeEventListener(_, fn) {
      this.heard.delete(fn)
    }
    terminate() {
      this.gone = true
    }
    say(message) {
      for (const fn of [...this.heard]) fn({ data: { take: this.sent.at(-1).take, ...message } })
    }
  }
  class AudioContext {
    state = 'running'
    audioWorklet = { addModule: async () => {} }
    createMediaStreamSource = () => ({ connect() {} })
    async resume() {}
    async close() {}
  }
  const fake = {
    Worker,
    AudioContext,
    AudioWorkletNode: class {
      port = {}
    },
    localStorage: { getItem: () => null, setItem() {} },
  }
  for (const [key, value] of Object.entries(fake)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const begin = async () => {
    const seen = { ends: [], text: '', broken: 0 }
    const mic = await recordVoice(async () => ({ getTracks: () => [] }), {
      write: (text) => (seen.text = text),
      load() {},
      end: (problem) => seen.ends.push(problem),
      broken: () => seen.broken++,
    })
    return { mic, seen, worker: workers.at(-1) }
  }

  const slow = await begin()
  t.mock.timers.tick(300_000)
  assert.deepEqual(slow.seen.ends, [], 'no limit while the person speaks')
  slow.mic.stop()
  t.mock.timers.tick(80_000)
  slow.worker.say({ type: 'heard' })
  t.mock.timers.tick(80_000)
  slow.worker.say({ type: 'load', share: 0.5 })
  t.mock.timers.tick(80_000)
  slow.worker.say({ type: 'done', text: 'Hello' })
  t.mock.timers.tick(100_000)
  assert.deepEqual([slow.seen.text, slow.seen.ends], ['Hello', [undefined]])
  assert.ok(!slow.worker.gone)

  const stuck = await begin()
  stuck.mic.stop()
  t.mock.timers.tick(90_000)
  assert.deepEqual(stuck.seen.ends, ['Tandem couldn’t write your words. Record them again.'])
  assert.equal(stuck.seen.broken, 0)
  assert.ok(stuck.worker.gone)

  const next = await begin()
  assert.notEqual(next.worker, stuck.worker, 'the next recording gets a new worker')
  next.mic.stop()
  next.mic.drop()
  t.mock.timers.tick(100_000)
  assert.deepEqual(next.seen.ends, [], 'a discarded recording says nothing')
})
