import { exampleData, pairedSession, models, other } from './example-fixture.mjs'
import { sample } from './round-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { add, snapshot, latest, dirty, consolidate, manualPrompt, modes } from '../src/workspace.js'

const user = 'Design a football app for scouting academies.'
async function run(s, prompt = user, reply = null) {
  add(s, 'You', prompt)
  const result = await sample(s, prompt, reply)
  for (const { author, text, ...attrs } of result) add(s, author, text, attrs)
  return result
}

for (const mode in modes)
  for (const lead of models) {
    test(mode + ' led by ' + lead, async () => {
      const s = pairedSession()
      s.mode = mode
      s.lead = lead
      s.context.audience = 'Coaches'
      const list = await run(s)
      assert.deepEqual(
        list.map((m) => m.author),
        [lead, other(lead)],
      )
      assert.match(list[0].text, /Coaches/)
      assert.ok(list.some((m) => /player/i.test(m.text)))
      const draft = consolidate(s)
      assert.ok(draft.includes(user))
      for (const response of list) assert.ok(draft.includes(response.takeaway))
      if (mode === 'Parallel') assert.equal(list[1].note, 'Independent take')
      if (mode === 'Critique') assert.match(list[1].note, /Reviewing/)
    })
  }
test('Edits survive new input, and old versions remain immutable', async () => {
  const s = pairedSession()
  await run(s)
  snapshot(s, consolidate(s) + '\nPilot in Sunderland.', 'Edited')
  assert.equal(dirty(s), false)
  s.context.constraints = 'No payment details'
  assert.ok(dirty(s))
  const imported = add(s, 'Claude', 'Use anonymised reports.', { manual: true })
  const updated = consolidate(s)
  assert.ok(updated.includes(imported.text))
  assert.ok(updated.includes('Pilot in Sunderland.'))
  assert.ok(updated.includes('No payment details'))
  snapshot(s, updated, 'Simulated synthesis')
  assert.equal(latest(s).number, 2)
  assert.ok(!s.versions[0].text.includes(imported.text))
  snapshot(s, s.versions[0].text, 'Restore', s.versions[0])
  assert.ok(dirty(s))
  assert.ok(!latest(s).text.includes(imported.text))
})
test('Targeted review uses the quoted contribution', async () => {
  const s = exampleData().sessions[0]
  s.target = 'Claude'
  const list = await run(s, 'Critique this suggestion.', s.messages[1])
  assert.equal(list.length, 1)
  assert.equal(list[0].author, 'Claude')
  assert.match(list[0].text, /tie/)
  assert.ok(consolidate(s).includes(list[0].takeaway))
})
test('Manual handoff includes the selected model instructions, imported replies and the draft', () => {
  const s = exampleData().sessions[0]
  s.roles.GPT = { name: 'Engineer', task: 'Design a private workspace.' }
  add(s, 'Claude', 'Check the scope.', { manual: true })
  const prompt = manualPrompt(s, 'GPT')
  for (const item of [
    'Engineer',
    'Design a private workspace.',
    s.context.audience,
    'Claude (imported)',
    'Check the scope.',
    latest(s).text,
  ])
    assert.ok(prompt.includes(item))
})
