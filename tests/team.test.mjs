import { pairedSession } from './example-fixture.mjs'
import { sample } from './round-fixture.mjs'
import { recipients } from '../core/runner.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addMember,
  candidates,
  catalogue,
  memberNames,
  mentionRange,
  migrate,
  nextHandle,
  removeMember,
  replaceMention,
  route,
} from '../src/models.ts'
import { add, consolidate, freshSession, manualPrompt, modes, role } from '../src/workspace.js'
import { makeSession, exportTranscript } from '../src/imports/session.js'
import { parseTranscript } from '../src/imports/parse.ts'

function team() {
  const s = pairedSession()
  addMember(s, { family: 'Gemini', handle: 'Gemini' }, role('Researcher'))
  s.lead = 'Gemini'
  return s
}
const authors = (messages) => messages.map((m) => m.author)

test('a message with no @ reaches every selected model, lead first, on the first turn and the next', () => {
  const s = freshSession()
  s.team = ['DeepSeek', 'GPT', 'Mistral'].map((handle) => ({ handle, family: handle }))
  s.lead = 'GPT'
  const text = 'hello, i wanna discuss a problem idea'
  assert.deepEqual(route(s, text).keys, ['GPT', 'DeepSeek', 'Mistral'])
  add(s, 'You', text)
  add(s, 'GPT', 'What is the problem?')
  assert.deepEqual(route(s, 'it is about parcel theft').keys, ['GPT', 'DeepSeek', 'Mistral'])
  assert.deepEqual(route(s, '@DeepSeek only you').keys, ['DeepSeek'])
  s.target = 'Mistral'
  assert.deepEqual(route(s, 'just you').keys, ['Mistral'])
  assert.deepEqual(route(s, '@all back to the session').keys, ['GPT', 'DeepSeek', 'Mistral'])
})

test('an existing two-model session retains its roles, lead and history', () => {
  const s = pairedSession()
  const before = add(s, 'You', 'Our original idea')
  delete s.team
  s.target = 'Both models'
  s.roles.GPT.task = 'Plan a study'
  s.lead = 'Claude'
  migrate(s)
  assert.deepEqual(route(s, 'Begin').keys, ['Claude', 'GPT'])
  assert.equal(s.roles.GPT.task, 'Plan a study')
  assert.equal(s.messages[0], before)
  s.target = 'Claude'
  assert.deepEqual(route(migrate(s), 'Next').keys, ['Claude'])
})

test('one turn can have one, several or all recipients without changing the next audience', () => {
  const s = team()
  s.target = 'Claude'
  assert.deepEqual(route(s, '@GEMINI check').keys, ['Gemini'])
  const turn = route(s, '@GPT, @Gemini @gpt compare')
  assert.deepEqual(turn.keys, ['GPT', 'Gemini'])
  assert.equal(turn.prompt, 'compare')
  assert.deepEqual(route(s, '@GPT @ALL check').keys, ['Gemini', 'GPT', 'Claude'])
  assert.deepEqual(route(s, 'Follow up with team@example.org').keys, ['Claude'])
  assert.deepEqual(route(s, '@chatgpt, what do you think?').keys, ['GPT'])
  assert.deepEqual(route(s, '@Gemni test').unknown, ['Gemni'])
  assert.throws(() => recipients(s, '@Gemni @all test'), /Choose a model/)
  assert.equal(route(s, '@Claude @Gemini ').prompt, '')
})

test('suggestions replace the token under the caret and preserve the rest of the draft', () => {
  const s = team(),
    text = 'Ask @Gemin for a second pass.'
  const range = mentionRange(text, 7)
  assert.equal(range.query, 'ge')
  assert.deepEqual(
    candidates(s, range.query).map((m) => m.handle),
    ['Gemini'],
  )
  assert.equal(candidates(s, '')[0].handle, 'all')
  assert.deepEqual(replaceMention(text, range, 'Gemini'), {
    value: 'Ask @Gemini for a second pass.',
    caret: 12,
  })
  assert.equal(mentionRange('example@co', 10), null)
})

test('unique handles keep accounts and models distinct', () => {
  const s = team()
  for (const id of ['Office', 'Personal']) {
    const handle = nextHandle(s, 'Gemini', id)
    addMember(s, { family: 'Gemini', handle, accountId: id, modelId: 'google/gemini' }, role('Critic'))
  }
  assert.equal(nextHandle(s, 'Gemini', 'Office'), 'Gemini-Office-2')
  assert.deepEqual(route(s, '@Gemini-personal @Gemini-office Test').keys, [
    'Gemini-Personal',
    'Gemini-Office',
  ])
  assert.deepEqual(route(s, '@Gemini Test').keys, ['Gemini'])
  removeMember(s, 'Gemini')
  assert.deepEqual(route(s, '@Gemini Test').unknown, ['Gemini'])
  for (const handle of [
    'all',
    'gPt',
    'Claude',
    'Gemini-OFFICE',
    'constructor',
    'You',
    'two words',
    '<b>',
  ]) {
    assert.throws(() => addMember(s, { family: 'Gemini', handle }, role('Editor')))
  }
})

test('removal keeps contributions and resets invalid lead/target, including single-model sessions', () => {
  const s = team()
  const reply = add(s, 'Gemini', 'Schedule an interview.')
  s.target = 'Gemini'
  removeMember(s, 'Gemini')
  assert.deepEqual(route(s, 'Continue').keys, ['GPT', 'Claude'])
  assert.equal(s.messages[0], reply)
  assert.equal(s.roles.Gemini, undefined)
  removeMember(s, 'GPT')
  assert.deepEqual(
    recipients(s, '@all try again').map((a) => a.handle),
    ['Claude'],
  )
  removeMember(s, 'Claude')
  assert.deepEqual(route(s, '@all').keys, [])
  assert.throws(() => recipients(s, 'Continue'), /Choose a model/)
})

test('imported sessions start without participants', () => {
  const s = team()
  add(s, 'Gemini', 'Interview ten people.')
  const rows = parseTranscript(exportTranscript(s)).chats[0].messages.map((m) => ({
    ...m,
    chosen: true,
  }))
  const imported = makeSession({ title: 'Research', rows, source: { kind: 'file' } })
  assert.deepEqual(memberNames(imported), [])
  assert.equal(imported.messages[0].author, 'Gemini')
  assert.equal(imported.messages[0].simulated, true)
  assert.equal(imported.messages[0].manual, true)
})

for (const mode of Object.keys(modes)) {
  test(mode + ' handles any team size and only the explicitly mentioned recipients', async () => {
    const s = team()
    s.mode = mode
    addMember(s, { family: 'Grok', handle: 'Grok' }, role('Critic'))
    assert.deepEqual(authors(await sample(s, '@claude @gemini plan')), ['Claude', 'Gemini'])
    assert.deepEqual(authors(await sample(s, '@Grok plan')), ['Grok'])
    const all = await sample(s, '@all plan a group trip')
    assert.deepEqual(authors(all), ['Gemini', 'GPT', 'Claude', 'Grok'])
    if (mode === 'Handoff') assert.match(all.at(-1).note, /Claude/)
    if (mode === 'Critique') assert.match(all.at(-1).note, /Reviewing Claude/)
    if (mode === 'Parallel') assert.ok(all.slice(1).every((m) => m.note === 'Independent take'))
  })
}

test('the complete directory can collaborate without GPT or Claude', async () => {
  const s = pairedSession()
  for (const { family, role: job } of catalogue.slice(2))
    addMember(s, { family, handle: family }, role(job))
  removeMember(s, 'GPT')
  removeMember(s, 'Claude')
  assert.deepEqual(authors(await sample(s, '@all Outline a product')), memberNames(s))
  assert.deepEqual(route(s, '@Sonar @Grok review').keys, ['Sonar', 'Grok'])
  assert.deepEqual(route(s, '@claude review').unknown, ['claude'])
})

test('multi-model review and synthesis retain content and drop addressing instructions', async () => {
  const s = team()
  s.roles.Gemini.task = 'Run two field interviews.'
  const question = '@Gemini Plan the pilot'
  add(s, 'You', question, { request: route(s, question).prompt })
  const answer = (await sample(s, question))[0]
  assert.match(manualPrompt(s, 'Gemini'), /Run two field interviews/)
  assert.doesNotMatch(answer.text, /Run two field interviews/)
  const reply = add(s, 'Gemini', answer.text, answer)
  const task = 'Critique this suggestion and propose a practical fix.'
  add(s, 'You', '@GPT ' + task, { request: task })
  const review = (await sample(s, '@GPT ' + task, reply))[0]
  assert.equal(review.note, 'Reviewing Gemini')
  add(s, 'GPT', review.text, review)
  const synthesis = consolidate(s)
  assert.ok(synthesis.includes(answer.takeaway))
  assert.ok(synthesis.includes(review.takeaway))
  assert.doesNotMatch(synthesis, /@Gemini|@GPT|Critique this suggestion/)
  const prompt = manualPrompt(s, 'Claude')
  assert.match(prompt, /Gemini \(Researcher\)/)
  assert.match(prompt, /GPT \(Product strategist\)/)
})
test('mentions inside code do not invite more models', () => {
  const s = team()
  const message = '@Gemini explain `@all` here\n```\n@Claude @method\n```'
  assert.deepEqual(route(s, message).keys, ['Gemini'])
  assert.deepEqual(route(s, message).unknown, [])
  assert.ok(route(s, message).prompt.includes('@Claude @method'))
})
