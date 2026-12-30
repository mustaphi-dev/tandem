import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HomeDraft, typed } from '../src/home.ts'
import { keepIdea, takeIdea } from '../src/idea.ts'
import { starterTeam } from '../src/library.js'
import { modelList } from '../server/bedrock.ts'

const file = { kind: 'file', id: 'aaaaaaaaaaaaaaaa', name: 'notes.md', text: 'Notes' }
const photo = { kind: 'image', id: 'bbbbbbbbbbbbbbbb', name: 'photo.webp' }
const images = { [photo.id]: 'data:image/webp;base64,AA' }
function memory(limit = Infinity) {
  const items = new Map()
  return {
    setItem(key, value) {
      if (value.length > limit) throw new Error('QuotaExceededError')
      items.set(key, value)
    },
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => items.delete(key),
  }
}

test('models and files chosen before sign-in reach the new session once', () => {
  const tab = memory()
  const home = new HomeDraft({ begin: (idea) => keepIdea(tab, idea.text, idea.mode, idea) })
  assert.ok(home.signedOut)
  home.choose(['Mistral'])
  home.input('@GPT plan a trip', 16)
  home.session.attachments = [file, photo]
  home.session.images = images
  home.send()
  const idea = takeIdea(tab)
  assert.deepEqual(idea, {
    text: '@GPT plan a trip',
    mode: undefined,
    handles: ['Mistral', 'GPT'],
    attachments: [file, photo],
    images,
  })
  assert.equal(takeIdea(tab), null)
  // Coming back from sign-in puts the same draft in the box.
  const back = new HomeDraft({ draft: idea, begin() {} })
  assert.deepEqual(
    back.session.team.map((a) => a.handle),
    ['Mistral', 'GPT'],
  )
  assert.deepEqual(back.session.attachments, [file, photo])
})

test('an empty box sends nothing, and files alone are enough', () => {
  const sent = []
  const home = new HomeDraft({ begin: (idea) => sent.push(idea) })
  home.input('   ')
  home.send()
  assert.equal(sent.length, 0)
  home.session.attachments = [file]
  home.send()
  assert.deepEqual(sent, [{ text: '', mode: undefined, attachments: [file], images: undefined }])
})

test('files too large for the tab are reported and the message stays in the box', () => {
  const tab = memory(20)
  const home = new HomeDraft({ begin: (idea) => keepIdea(tab, idea.text, idea.mode, idea) })
  home.input('Look at this')
  home.session.attachments = [file]
  home.send()
  assert.match(home.notice, /too large to keep while you sign in/)
  assert.equal(home.session.input, 'Look at this')
  assert.equal(takeIdea(tab), null)
  clearTimeout(home.timer)
})

test('the models shown before sign-in are ones the server includes, under the same names', () => {
  const included = modelList()
  for (const { modelId, name } of starterTeam)
    assert.equal(included.find((m) => m.id === modelId)?.name, name)
})

test('homepage suggestions are typed, held, deleted and followed by the next', () => {
  const shown = Array.from({ length: 400 }, (_, tick) => typed(['Plan a trip', 'Compare'], tick).text)
  assert.deepEqual(shown.slice(0, 4), ['', 'P', 'Pl', 'Pla'])
  const runs = shown.filter((text, i) => text !== shown[i - 1])
  const full = runs.indexOf('Plan a trip')
  assert.deepEqual(runs.slice(full, full + 8), [
    'Plan a trip',
    'Plan a tr',
    'Plan a ',
    'Plan ',
    'Pla',
    'P',
    '',
    'C',
  ])
  assert.ok(runs.lastIndexOf('Plan a trip') > runs.indexOf('Compare'), 'starts over')
  assert.equal(shown.filter((text) => text === 'Compare').length > 90, true)
})
