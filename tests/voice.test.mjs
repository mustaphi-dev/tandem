// Speech to text on the device (ADR-0058). The engine is a stand-in: the real one needs files that aren't in git.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { files, folder, origin, pack } from '../src/voice-files.ts'
import { choose, listen, weigh } from '../src/voice-listener.ts'
import { roomy } from '../src/voice.ts'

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
    finish: () => `all ${pushed / 16000}s` + (options.end ?? ''),
  }
  const recording = listen(engine, options.fetch ?? (async (file) => file), {
    known: ['en'],
    live: () => true,
    ...options,
  })
  return { log, recording }
}
const say = async (recording, seconds) => {
  for (let i = 0; i < seconds; i++) await recording.hear(second())
}

test('another language is found once enough of it is heard, and nothing said before is lost', async () => {
  const { log, recording } = setup(() => [
    { language: 'fr', p: 0.8 },
    { language: 'en', p: 0.02 },
  ])
  await say(recording, 8)
  assert.deepEqual(log, ['load en-ru-uk.tzf.gz', 'start en', 'load fr-de.tzf.gz', 'start fr'])
  assert.deepEqual(await recording.stop(), { text: 'all 8s', language: 'fr' })
})
test('a short phrase stays in a language the person speaks, however sure the detector is', () => {
  const heard = (language, p, en) => [
    { language, p },
    { language: 'en', p: en },
  ]
  // Real answers of the detector to English phrases.
  assert.equal(choose(heard('as', 0.36, 0.01), 1.2, ['en'], 'en'), 'en')
  assert.equal(choose(heard('uk', 0.88, 0.02), 0.9, ['en'], 'en'), 'en')
  assert.equal(choose(heard('km', 0.82, 0.1), 2.3, ['en'], 'en'), 'en')
  assert.equal(choose(heard('ja', 0.94, 0.01), 2.2, ['en'], 'en'), 'ja')
  assert.equal(choose(heard('fr', 0.63, 0.02), 4.9, ['en'], 'en'), 'fr')
  // Between two languages the person speaks, a word is enough.
  assert.equal(choose(heard('fr', 0.4, 0.05), 0.8, ['en', 'fr'], 'en'), 'fr')
})
test('a short or doubtful recording does not decide the language of the next one', async () => {
  const { recording } = setup(() => [{ language: 'fr', p: 0.95 }])
  await say(recording, 5)
  assert.equal((await recording.stop()).language, undefined)
})
test('one short word is written in the person’s own language', async () => {
  const { log, recording } = setup(() => assert.fail('too short to tell'), { end: '...' })
  await recording.hear(new Float32Array(4000).fill(0.1))
  assert.equal((await recording.stop()).text, 'all 0.25s.')
  assert.deepEqual(log, ['load en-ru-uk.tzf.gz', 'start en'])
})
test('silence says nothing about the language', async () => {
  const { recording } = setup(() => assert.fail('nothing to detect'), { silent: true })
  await say(recording, 5)
  assert.equal((await recording.stop()).language, undefined)
})
test('an older recording that is still downloading leaves the engine alone', async () => {
  let live = true
  const { log, recording } = setup(() => [], {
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
test('the files are fetched ahead only where 40 MB does no harm', () => {
  assert.ok(roomy(false))
  assert.ok(roomy(false, { effectiveType: '4g' }, 2e9))
  assert.ok(!roomy(true))
  assert.ok(!roomy(false, { saveData: true }))
  assert.ok(!roomy(false, { type: 'cellular' }))
  assert.ok(!roomy(false, { effectiveType: '3g' }))
  assert.ok(!roomy(false, {}, 1e8))
})
