import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ownMicrophone, record, takesTrack, words } from '../src/speech.ts'

function setup(wait) {
  const log = []
  let mic
  class Engine {
    constructor() {
      mic = this
    }
    start() {}
    stop() {
      log.push('stop')
    }
    abort() {
      log.push('abort')
    }
  }
  const recording = record(
    Engine,
    { write: (text) => log.push(text), end: (problem) => log.push(['end', problem]) },
    undefined,
    wait,
  )
  return {
    log,
    mic,
    recording,
    say: (...parts) => mic.onresult({ results: parts.map((transcript) => [{ transcript }]) }),
  }
}

test('pieces of speech join into one line', () => {
  assert.equal(
    words([[{ transcript: 'plan a trip' }], [{ transcript: ' ' }], [{ transcript: ' to Accra ' }]]),
    'plan a trip to Accra',
  )
})

test('stopping waits for the last words before it ends', () => {
  const { log, mic, recording, say } = setup()
  say('plan a')
  recording.stop()
  say('plan a trip')
  mic.onend()
  assert.deepEqual(log, ['plan a', 'stop', 'plan a trip', ['end', undefined]])
})

test('a browser that never says it ended still ends once', async () => {
  const { log, recording, say } = setup(5)
  say('hello')
  recording.stop()
  recording.stop()
  await new Promise((done) => setTimeout(done, 30))
  assert.equal(log.filter((entry) => entry[0] === 'end').length, 1)
})

test('discarding ignores words that arrive late', () => {
  const { log, mic, recording } = setup()
  recording.drop()
  assert.deepEqual([mic.onresult, mic.onend, mic.onerror], [null, null, null])
  assert.deepEqual(log, ['abort'])
})

test('a refused microphone and silence are explained, not sent', () => {
  const refused = setup()
  refused.mic.onerror({ error: 'not-allowed' })
  refused.mic.onend()
  assert.match(refused.log[0][1], /Allow the microphone/)
  const silent = setup()
  silent.mic.onerror({ error: 'no-speech' })
  silent.mic.onend()
  assert.match(silent.log[0][1], /Didn’t hear anything/)
})

test('an iPhone is skipped only when the computer has its own microphone', () => {
  const input = (deviceId, label) => ({ kind: 'audioinput', deviceId, label })
  const phone = input('p', 'Someone’s iPhone Microphone'),
    mac = input('m', 'MacBook Pro Microphone (Built-in)'),
    headset = input('h', 'USB Headset')
  assert.equal(
    ownMicrophone([input('default', 'Default - Someone’s iPhone Microphone'), phone, headset, mac]),
    'm',
  )
  assert.equal(
    ownMicrophone([input('default', 'Default - USB Headset'), phone, headset, mac]),
    undefined,
  )
  assert.equal(
    ownMicrophone([input('default', 'Default - Someone’s iPhone Microphone'), phone]),
    undefined,
  )
  assert.equal(ownMicrophone([input('', '')]), undefined)
})

test('only browsers that accept a chosen microphone are given one', () => {
  assert.equal(
    takesTrack('Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36'),
    true,
  )
  assert.equal(
    takesTrack('Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36'),
    false,
  )
  assert.equal(
    takesTrack('Mozilla/5.0 (Linux; Android 15) Chrome/159.0.0.0 Mobile Safari/537.36'),
    false,
  )
  assert.equal(
    takesTrack('Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/27.0 Safari/605.1.15'),
    false,
  )
})
