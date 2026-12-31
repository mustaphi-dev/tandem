// Speech to text on the device (ADR-0058). The engine is a stand-in: the real one needs files that aren't in git.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { files, folder, origin, pack } from '../src/voice-files.ts'
import { listen, weigh } from '../src/voice-listener.ts'

const second = () => new Float32Array(16000).fill(0.1)
function setup(hears, options = {}) {
  const log = []
  let pushed = 0
  const engine = {
    speech: (sound) => (options.silent ? new Float32Array(0) : sound),
    detect: (speech) => hears(speech.length / 16000),
    load: (data) => log.push('load ' + data),
    start(code) {
      log.push('start ' + code)
      pushed = 0
    },
    push: (sound) => `${(pushed += sound.length) / 16000}s`,
    finish: () => `all ${pushed / 16000}s`,
  }
  const written = []
  const recording = listen(engine, options.fetch ?? (async (file) => file), {
    own: ['en'],
    live: () => true,
    write: (text) => written.push(text),
    ...options,
  })
  return { log, written, recording }
}
const say = async (recording, seconds) => {
  for (let i = 0; i < seconds; i++) await recording.hear(second())
}

test('a first recording waits for the language, then nothing said before is lost', async () => {
  const { log, written, recording } = setup((s) => [
    { language: 'fr', p: s < 2 ? 0.5 : 0.95 },
    { language: 'it', p: s < 2 ? 0.5 : 0.05 },
  ])
  await say(recording, 3)
  assert.deepEqual(log, ['load fr-de.tzf.gz', 'start fr'])
  assert.deepEqual(written, ['2s', '3s'])
  assert.deepEqual(await recording.stop(), { text: 'all 3s', language: 'fr' })
})
test('the language of last time starts at once, and changes when another is heard', async () => {
  const { log, recording } = setup(
    (s) => [
      { language: 'de', p: s < 2 ? 0.3 : 0.98 },
      { language: 'en', p: s < 2 ? 0.7 : 0.02 },
    ],
    { last: 'en' },
  )
  await say(recording, 3)
  assert.deepEqual(log, ['load en-ru-uk.tzf.gz', 'start en', 'load fr-de.tzf.gz', 'start de'])
  assert.equal((await recording.stop()).text, 'all 3s')
})
test('a weak guess does not change the language', async () => {
  const { log, recording } = setup(
    () => [
      { language: 'my', p: 0.46 },
      { language: 'en', p: 0.2 },
    ],
    { last: 'en' },
  )
  await say(recording, 6)
  assert.deepEqual(log, ['load en-ru-uk.tzf.gz', 'start en'])
  assert.equal((await recording.stop()).language, 'en')
})
test('one short word is written in the person’s own language', async () => {
  const { log, recording } = setup(() => assert.fail('too short to tell'))
  await recording.hear(new Float32Array(4000).fill(0.1))
  assert.equal((await recording.stop()).text, 'all 0.25s')
  assert.deepEqual(log, ['load en-ru-uk.tzf.gz', 'start en'])
})
test('silence downloads no language and gives no text', async () => {
  const { log, recording } = setup(() => assert.fail('nothing to detect'), { silent: true })
  await say(recording, 5)
  assert.equal((await recording.stop()).text, '')
  assert.deepEqual(log, [])
})
test('an older recording that is still downloading leaves the engine alone', async () => {
  let live = true
  const { log, recording } = setup(() => [], {
    last: 'en',
    live: () => live,
    fetch: async (file) => {
      live = false
      return file
    },
  })
  await assert.rejects(recording.hear(second()), /Over/)
  assert.deepEqual(log, [])
})
test('the person’s own languages count more, and a language without a file never wins', () => {
  const guesses = [
    { language: 'sw', p: 0.5 },
    { language: 'my', p: 0.3 },
    { language: 'en', p: 0.2 },
  ]
  assert.deepEqual(
    weigh(guesses, ['en']).map((g) => g.language),
    ['en', 'my'],
  )
})
test('each language has the right file, pinned to one version', () => {
  assert.equal(pack('en').file, 'en-ru-uk.tzf.gz')
  assert.equal(pack('es').file, 'en-es-it-pt.tzf.gz')
  assert.deepEqual(pack('nn'), { file: 'nl-sv-no-da-is-af.tzf.gz', code: 'no-Nynorsk' })
  assert.deepEqual(pack('ku-Sorani'), { file: 'ku.tzf.gz', code: 'ku-Sorani' })
  assert.equal(pack('sw'), undefined)
  for (const [name, [size, hash]] of Object.entries(files)) {
    assert.match(hash, /^[0-9a-f]{64}$/, name)
    assert.ok(size > 0)
    assert.match(origin(name), /\/[0-9a-f]{40}\//)
  }
  assert.ok(origin('en-ru-uk.tzf.gz').includes(folder.split('/')[2]))
})
