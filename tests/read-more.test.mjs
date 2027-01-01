// Each connected model is given as much as it can read (ADR-0066, issue #317).
import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { pairedSession } from './example-fixture.mjs'
import { BUDGET, buildPrompt, mostRead } from '../core/prompt.ts'
import { complete, readsUpTo, refreshAccount } from '../src/openrouter.ts'

const sizes = { huge: 1_000_000, usual: 128_000, small: 32_768, tiny: 4096 }
/** A connected account whose models have these sizes. `answer` replies to each request. */
async function account(t, answer = () => new Response('data: [DONE]\n\n')) {
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/models')
      return Response.json({
        data: [
          ...Object.entries(sizes).map(([name, context_length]) => ({ id: 'x/' + name, context_length })),
          // The provider behind it reads less than the model could.
          { id: 'x/less', context_length: 1_000_000, top_provider: { context_length: 128_000 } },
          { id: 'x/unknown' },
        ],
      })
    sent.push(sentBody(options))
    return answer(sent.length)
  })
  await refreshAccount('own')
  return sent
}
const model = (name) => ({ accountId: 'own', modelId: 'x/' + name, handle: 'GPT', family: 'GPT' })
function chat(rounds, text = 'Words about the trip. ') {
  const s = pairedSession()
  s.messages = Array.from({ length: rounds }, (_, i) => [
    { id: 'q' + i, author: 'You', text: 'Question ' + i + '. ' + text.repeat(40), time: i },
    { id: 'a' + i, author: 'GPT', text: 'Answer ' + i + '. ' + text.repeat(40), time: i, live: true },
  ]).flat()
  s.messages.push({ id: 'last', author: 'You', text: 'What was decided first?', time: rounds })
  return s
}

test('a model is given what it can read, and less when the text takes more tokens', async (t) => {
  await account(t)
  const s = chat(3)
  const reads = (name, session = s) => readsUpTo(model(name), session)
  assert.equal(reads('huge'), mostRead)
  assert.ok(reads('usual') > 2 * BUDGET && reads('usual') < 128_000 * 2.5)
  assert.equal(reads('less'), reads('usual'))
  assert.ok(reads('small') < BUDGET && reads('tiny') < reads('small'))
  assert.equal(reads('unknown'), BUDGET)
  assert.equal(readsUpTo({ accountId: 'included', modelId: 'openai/gpt-oss-120b' }, s), BUDGET)
  assert.ok(reads('usual', chat(3, '旅行の計画について。')) < 128_000)
})

test('a long chat reaches a model with room in full, and one without as a summary', () => {
  const s = { ...chat(150), summary: { text: 'They chose Porto.', through: 'a120' } }
  const agent = s.team[0]
  const all = buildPrompt(s, agent, 'reply', '', '', [], mostRead)
  for (const i of [0, 60, 149]) assert.ok(all.includes('Answer ' + i + '. ' + 'Words about the trip. '.repeat(40).trim()))
  assert.doesNotMatch(all, /Summary of the earlier/)
  // Too long even for a large model: the summary, and every older message that still fits.
  const most = buildPrompt(s, agent, 'reply', '', '', [], 200_000)
  assert.ok(most.length <= 200_000 && most.length > 140_000)
  assert.match(most, /They chose Porto\.[^]*Answer 100\. Words/)
  assert.doesNotMatch(most, /Answer 0\./)
  for (const budget of [BUDGET, 60000, 24000]) {
    const prompt = buildPrompt(s, agent, 'reply', '', '', [], budget)
    assert.ok(prompt.length <= budget)
    assert.match(prompt, /They chose Porto\.[^]*Answer 149\.[^]*What was decided first\?/)
    assert.doesNotMatch(prompt, /Answer 0\./)
  }
})

test('a prompt the provider refuses is sent once more, shorter, and a small model keeps less room to answer', async (t) => {
  const refused = () => Response.json({ error: 'OpenRouter could not complete this request.' }, { status: 502 })
  const sent = await account(t, (n) =>
    n === 1 || n > 2 ? refused() : new Response('data: {"choices":[{"delta":{"content":"Porto"}}]}\n\ndata: [DONE]\n\n'),
  )
  const ask = (name, length) =>
    Array.fromAsync(
      complete({ agent: model(name), kind: 'reply', prompt: 'a'.repeat(length), signal: new AbortController().signal }),
    )
  assert.deepEqual(await ask('huge', 500_000), ['Porto'])
  assert.deepEqual(sent.map((body) => body.prompt.length), [500_000, BUDGET])
  await assert.rejects(ask('tiny', 20_000))
  assert.equal(sent.length, 3, 'a short prompt is not tried again')
  assert.deepEqual(sent.map((body) => body.longest), [16000, 16000, 1024])
})
