import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, blocks, changes, compare, splitDisagreements } from '../core/review.ts'
import { synthesize } from '../core/runner.ts'
import { instruction } from '../core/prompt.ts'
import { synthesisState, combineTakeaways } from '../src/editor.ts'
import { freshSession, add, role } from '../src/workspace.js'
import { addMember } from '../src/models.ts'

const before =
  '# Plan\n\nLaunch in May.\n\n- Record three episodes\n- Book guests\n\n```\ncode\n\nblock\n```'
const after =
  '# Plan\n\nLaunch in June after a pilot.\n\n- Record three episodes\n- Book guests\n\n```\ncode\n\nblock\n```\n\n## Budget\n\n$500.'

test('blocks split on blank lines and keep fenced code whole', () => {
  assert.deepEqual(blocks(before), [
    '# Plan',
    'Launch in May.',
    '- Record three episodes\n- Book guests',
    '```\ncode\n\nblock\n```',
  ])
})

test('changes group replaced and added blocks between unchanged ones', () => {
  const hunks = compare(before, after)
  assert.equal(changes(hunks), 2)
  assert.deepEqual(hunks[1], { removed: ['Launch in May.'], added: ['Launch in June after a pilot.'] })
  assert.deepEqual(hunks.at(-1), { removed: [], added: ['## Budget', '$500.'] })
  assert.equal(apply(hunks), after)
  assert.equal(apply(hunks, [false, false]), before)
  assert.equal(apply(hunks, [null, false]), after.slice(0, after.indexOf('\n\n## Budget')))
  assert.equal(changes(compare(before, before.replace('May.', 'May.  '))), 0)
})

test('the disagreements section is split off the draft', () => {
  const parsed = splitDisagreements(
    'Doc body.\n\n## Disagreements\n\n- @GPT wants May, @DeepSeek wants June\n  after a pilot.\n- Budget: $500 vs $1,000',
  )
  assert.equal(parsed.text, 'Doc body.')
  assert.deepEqual(parsed.disagreements, [
    '@GPT wants May, @DeepSeek wants June after a pilot.',
    'Budget: $500 vs $1,000',
  ])
  assert.deepEqual(splitDisagreements('Doc.\n\n## Disagreements\nNone.'), {
    text: 'Doc.',
    disagreements: [],
  })
  assert.deepEqual(splitDisagreements('Doc only.'), { text: 'Doc only.', disagreements: [] })
  assert.deepEqual(
    splitDisagreements(
      'Doc.\n\n## Disagreements\n\n- **Focus** – *Ada* wants density.\n- **KPI** – keep the rate.\n\n---',
    ).disagreements,
    ['**Focus** – *Ada* wants density.', '**KPI** – keep the rate.'],
  )
})

test('the editor is asked for disagreements and they are stored with the version', async () => {
  assert.match(instruction.synthesis, /## Disagreements/)
  const s = freshSession()
  addMember(
    s,
    { handle: 'GPT', family: 'GPT', accountId: 'tandem', modelId: 'openai/x' },
    role('Editor'),
  )
  add(s, 'You', 'Plan the launch')
  const v = await synthesize(
    s,
    s.team[0],
    async function* () {
      yield '# Launch\n\nShip in June.\n\n## Disagreements\n- Date: May or June'
    },
    new AbortController().signal,
  )
  assert.equal(v.text, '# Launch\n\nShip in June.')
  assert.deepEqual(v.disagreements, ['Date: May or June'])
})

test('a pending review blocks local combining until it is closed', () => {
  const s = freshSession()
  add(s, 'You', 'First idea that is long enough to count as a takeaway.')
  s.versions.push({ text: 'Old', number: 1, tag: 't', at: 0, context: '{}', time: 1 })
  s.proposal = { ...s.versions[0], text: 'New', number: 2 }
  assert.equal(synthesisState(s), 'reviewing')
  assert.equal(combineTakeaways(s), false)
  delete s.proposal
  assert.notEqual(synthesisState(s), 'reviewing')
})
