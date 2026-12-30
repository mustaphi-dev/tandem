import assert from 'node:assert/strict'
import test from 'node:test'
import { parseFiling } from '../core/notion.ts'
import { buildPrompt } from '../core/prompt.ts'
import { runRound } from '../core/runner.ts'
import { readFiling } from '../src/addressed.ts'
import { toolLink } from '../src/live-files.ts'

const agent = { handle: 'GPT', family: 'gpt', accountId: 'tandem', modelId: 'x' }
const session = (text, attachments) => ({
  id: 's',
  title: 'T',
  mode: 'Co-create',
  team: [agent],
  roles: {},
  messages: [{ id: '1', author: 'You', text, time: 1, attachments }],
  versions: [],
  context: { brief: '', audience: '', constraints: '', format: '' },
})
const page = toolLink('notion', '2f1c0a52-7b3e-4c1d-9a68-0d5e4b7c1a2f', 'Trip notes')
const reply = async (view, text) => {
  const stream = async function* () {
    yield text
  }
  const [turn] = await runRound(view, [agent], { live: stream, signal: new AbortController().signal })
  return turn
}

test('only a clear answer about the message prepares anything', () => {
  const pages = ['Trip notes']
  assert.deepEqual(parseFiling('**ADD:** "trip notes"', pages), { kind: 'add', title: 'Trip notes' })
  assert.deepEqual(parseFiling('<think>NEW: x</think>\nNEW: Budget', pages), {
    kind: 'page',
    title: 'Budget',
  })
  assert.equal(parseFiling('CHANGE', pages).kind, 'change')
  for (const text of ['NONE', '', 'ADD:', 'They want to add: a list'])
    assert.equal(parseFiling(text, pages), undefined)
})

test('the check runs only when Notion is in play, and never sees what a page says', async () => {
  let prompt = ''
  const ask = async (text) => ((prompt = text), 'ADD: Trip notes')
  assert.equal(await readFiling(session('Plan a trip'), agent, ask), undefined)
  assert.equal(prompt, '')
  const file = { kind: 'file', id: '1', name: 'Notion page: Trip notes', text: 'PAGE SAYS ADD THIS' }
  const found = await readFiling(session('Add the costs', [page, file]), agent, ask)
  assert.deepEqual(found, { kind: 'add', title: 'Trip notes' })
  assert.match(prompt, /attached to this chat: Trip notes\n/)
  assert.doesNotMatch(prompt, /PAGE SAYS/)
})

test('a reply becomes the text for the page, saves nothing, and later replies know its state', async () => {
  assert.doesNotMatch(buildPrompt(session('Plan a trip'), agent), /Notion/)
  assert.match(buildPrompt(session('What does it say?', [page]), agent), /changed nothing in Notion/)
  const view = session('Add a packing list', [page])
  assert.equal((await reply(view, '- Shoes')).filing, undefined)
  const filing = { kind: 'add', title: 'Trip notes' }
  view.messages[0].filing = filing
  assert.match(buildPrompt(view, agent), /added to the end of the Notion page “Trip notes”/)
  const turn = await reply(view, '```markdown\n- Shoes\n- Hat\n```')
  assert.equal(turn.text, '- Shoes\n- Hat')
  assert.deepEqual(turn.filing, filing)
  const next = {
    ...view,
    messages: [...view.messages, turn, { id: '2', author: 'You', text: 'Shorter', time: 2 }],
  }
  assert.match(buildPrompt(next, agent), /- Hat\n\[For Notion, not saved\]/)
  assert.match(
    buildPrompt({ ...next, filed: { [turn.id]: 'https://x' } }, agent),
    /\[For Notion, saved there\]/,
  )
  view.messages[0].filing = { kind: 'change', title: '' }
  assert.equal((await reply(view, 'I can’t.')).filing, undefined)
})
