// The owner's 2026-12-19 transcript (issue #103): "hello" got three product questionnaires,
// and "@DeepSeek what is B2B?" was never answered.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPrompt, BUDGET } from '../core/prompt.ts'
import { freshSession, role, snapshot } from '../src/workspace.js'
import { route } from '../src/models.ts'

const agents = [
  ['GPT', 'openai', 'Product strategist'],
  ['DeepSeek', 'deepseek', 'Engineer'],
  ['Mistral', 'mistralai', 'Engineer'],
]
function session() {
  const s = freshSession()
  s.team = agents.map(([handle, family]) => ({ handle, family, name: handle, accountId: 'included' }))
  for (const [h, , r] of agents) s.roles[h] = role(r)
  s.lead = 'GPT'
  return s
}
let n = 0
const t = (author, text, extra = {}) => ({ id: 'm' + n++, author, text, time: 1, live: author !== 'You', ...extra })
const hello = t('You', 'hello', { request: 'hello', recipients: ['GPT', 'DeepSeek', 'Mistral'] })
const gpt = t(
  'GPT',
  "Hello! To get started, could you tell me what kind of product you have in mind and who it's for? Also, what primary problem or need do you want this product to address?",
)
const ds = t(
  'DeepSeek',
  "Hello! To build on GPT's point, my first question is: do you have a particular industry or platform in mind for this product (e.g., web app, mobile, B2B software)?",
)
const mi = t('Mistral', '- What stage is the idea in…?\n- What internal skills and resources … are already lined up…?')
const ask = t('You', '@DeepSeek what is B2B?', { request: 'what is B2B?', recipients: ['DeepSeek'] })
const at = (s, msgs, h) => buildPrompt({ ...s, messages: msgs }, s.team.find((a) => a.handle === h), 'reply')
const turn1 = at(session(), [hello], 'GPT')
const turn2 = at(session(), [hello, gpt, ds, mi], 'DeepSeek')
const asked = at(session(), [hello, gpt, ds, mi, ask], 'DeepSeek')

test('a question addressed to one model is the last thing it reads, labelled as addressed to it', () => {
  assert.ok(asked.endsWith('\n\nLatest message from the person, addressed to you\nwhat is B2B?'), asked.slice(-200))
  assert.ok(asked.indexOf('Mistral — - What stage') < asked.lastIndexOf('what is B2B?'))
  assert.doesNotMatch(asked, /Current request/)
  // A message sent to every model is not labelled as addressed to one of them.
  // GPT plans for the two engineers, so what to leave to them follows the message (ADR-0054).
  assert.match(turn1, /\n\nLatest message from the person\nhello\n\nBefore you reply\n[^\n]+$/)
})

test('the reply rules answer first and drop the "building on" pressure', () => {
  for (const prompt of [turn1, turn2, asked]) {
    assert.match(prompt, /If it asks you something, answer it plainly in your first sentence, before anything else/)
    assert.match(prompt, /never answer a direct question with more questions/)
    assert.doesNotMatch(prompt, /add a different point/)
    assert.doesNotMatch(prompt, /Build on prior contributions/)
    assert.doesNotMatch(prompt, /name them if you are building on/)
    assert.match(prompt, /Name one only to answer, agree or disagree with a specific point it made, and do not recap/)
    assert.match(prompt, /Write plain sentences in short paragraphs/)
    assert.match(prompt, /Reply to the message shown last\./)
    assert.ok(prompt.includes('If anyone asks whether you are a person, say you are an AI model.'))
  }
})

test('the greeting prompt has the small-talk rule and does not suggest a product', () => {
  assert.match(turn1, /If it is a greeting, thanks or other small talk, reply in one or two short sentences/)
  assert.match(turn1, /Do not assume a product, project or idea unless the Brief, the draft or the person mentions one/)
  for (const prompt of [turn1, asked]) {
    assert.doesNotMatch(prompt, /Product brief|Later shared draft/)
    assert.doesNotMatch(prompt, /\nFormat\n/)
  }
})

test('Format comes back once there is a Brief or a draft', () => {
  const briefed = session()
  briefed.context.brief = 'A parcel locker for flats'
  assert.match(at(briefed, [hello], 'GPT'), /\nFormat\nLater shared draft: Summary\./)
  const drafted = session()
  snapshot(drafted, '# Draft', 'Manual edit')
  assert.match(at(drafted, [hello], 'GPT'), /\nFormat\nLater shared draft: Summary\./)
})

test('the Takeaway line is only for a recommendation or decision', () => {
  assert.match(
    asked,
    /Only when you make a recommendation or decision, add a last line starting "Takeaway:" that states it in one short sentence\. A reply with no recommendation or decision has no such line\./,
  )
  assert.doesNotMatch(asked, /End with one short line starting "Takeaway:"/)
})

test('the latest message survives an oversized history and brief', () => {
  const s = session()
  s.context.brief = 'b'.repeat(50000)
  const old = Array.from({ length: 60 }, (_, i) => t('Mistral', 'Old ' + i + ' ' + 'r'.repeat(4000)))
  const prompt = at(s, [hello, ...old, ask], 'DeepSeek')
  assert.ok(prompt.length <= BUDGET)
  assert.ok(prompt.endsWith('addressed to you\nwhat is B2B?'))
})

test('small talk without @ goes to the first model only: by role, else the lead, else the first picked', () => {
  const s = session()
  for (const text of ['hello', 'hi!', 'thanks', 'good morning', 'Hey, how are you?'])
    assert.deepEqual(route(s, text).keys, ['GPT'], text)
  s.lead = 'Mistral'
  assert.deepEqual(route(s, 'hello').keys, ['GPT'], 'the strategist’s role comes first')
  s.roles = {}
  assert.deepEqual(route(s, 'hello').keys, ['Mistral'])
  s.lead = ''
  assert.deepEqual(route(s, 'hello').keys, ['GPT'])
  s.team.reverse()
  assert.deepEqual(route(s, 'thanks').keys, ['Mistral'])
})

test('@all and @Name still choose who answers small talk, and real messages still reach everyone', () => {
  const s = session()
  assert.deepEqual(route(s, '@all hello').keys, ['GPT', 'DeepSeek', 'Mistral'])
  assert.deepEqual(route(s, '@DeepSeek hi').keys, ['DeepSeek'])
  assert.deepEqual(route(s, 'what is B2B?').keys, ['GPT', 'DeepSeek', 'Mistral'])
  assert.deepEqual(route(s, 'hello, i wanna discuss a problem idea').keys, ['GPT', 'DeepSeek', 'Mistral'])
})

const bakery = 'I run a bakery and want to start selling bread to local cafés. What should I sort out first?'
const task = t('You', bakery, { request: bakery, recipients: ['GPT', 'DeepSeek', 'Mistral'] })
const call = t('GPT', 'List five nearby cafés and price one loaf.\n\n@Mistral how much extra daily output can a bakery add before it needs new ovens?')

test('a model called by another model\'s @ reads that call last, after the person\'s message', () => {
  const prompt = at(session(), [hello, gpt, task, call], 'Mistral')
  assert.ok(prompt.includes('\n\nLatest message, from GPT, addressed to you\n' + call.text), prompt.slice(-300))
  const person = prompt.lastIndexOf('Latest message from the person\n' + bakery)
  assert.ok(person > prompt.lastIndexOf('GPT — Hello!'), 'the person comes after the transcript')
  assert.ok(person < prompt.lastIndexOf('Latest message, from GPT'), 'and before the call')
  assert.equal(prompt.split('how much extra daily output').length, 2, 'the call is not repeated in the transcript')
  assert.match(prompt, /treat the person's message as context, and do not answer it again/)
})

// With roles, how to reply follows the last message (ADR-0054).
const closing = '\n\nBefore you reply\n'
test('in Handoff and Critique the previous speaker is last; in Co-create without @ the person is', () => {
  const plain = t('GPT', 'List five nearby cafés and price one loaf.')
  for (const mode of ['Handoff', 'Critique']) {
    const s = session()
    s.mode = mode
    assert.ok(at(s, [task, plain], 'Mistral').includes('\n\nLatest message, from GPT\n' + plain.text + closing), mode)
  }
  const prompt = at(session(), [task, plain], 'Mistral')
  assert.ok(prompt.includes('\n\nLatest message from the person\n' + bakery + closing))
  assert.match(prompt, /Transcript\nGPT — List five nearby cafés/)
  // A model's own earlier turn, or the person's own message, is never moved.
  assert.ok(at(session(), [task, call], 'GPT').includes('Latest message from the person\n' + bakery + closing))
})

test('small talk sent with attachments reaches every model', () => {
  const s = session()
  s.attachments = [{ kind: 'file', id: 'f', name: 'plan.md', text: 'Sell bread to cafés' }]
  assert.deepEqual(route(s, 'hi').keys, ['GPT', 'DeepSeek', 'Mistral'])
})

test('the @ caller is found even when another model spoke after it', () => {
  // The person asks GPT and DeepSeek; GPT calls @Mistral; DeepSeek replies before Mistral's turn.
  const two = t('You', bakery, { request: bakery, recipients: ['GPT', 'DeepSeek'] })
  const after = t('DeepSeek', 'Price per loaf should cover delivery too.')
  const prompt = at(session(), [two, call, after], 'Mistral')
  assert.ok(prompt.includes('\n\nLatest message, from GPT, addressed to you\n' + call.text), prompt.slice(-300))
  assert.match(prompt, /Transcript\nDeepSeek — Price per loaf/)
})

test('an @ written only in the caller\'s takeaway counts, as it does in the runner', () => {
  const quiet = t('GPT', 'List five nearby cafés and price one loaf.', { takeaway: 'Ask @Mistral about oven capacity.' })
  const prompt = at(session(), [task, quiet], 'Mistral')
  assert.ok(
    prompt.includes('\n\nLatest message, from GPT, addressed to you\n' + quiet.text + '\nTakeaway: Ask @Mistral about oven capacity.' + closing),
    prompt.slice(-300),
  )
})
