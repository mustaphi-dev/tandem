// The host ends a request after 60 seconds, or 28 without a byte (ADR-0056).
import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { steady } from '../server/steady.ts'
import { BUDGET } from '../core/prompt.ts'
import { resume } from '../src/openrouter.ts'

const say = (text) => 'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\n'
const body = (...parts) =>
  new ReadableStream({
    async start(c) {
      for (const part of parts)
        if (typeof part === 'number') await new Promise((done) => setTimeout(done, part))
        else if (part instanceof Error) return c.error(part)
        else c.enqueue(new TextEncoder().encode(part))
      c.close()
    },
  })
const read = (stream) => new Response(stream).text()

test('a silent model is kept alive, and a comment never lands inside a line', async () => {
  assert.match(await read(steady(body(60, say('Hi')), 'm', 20)), /^(: still working\n\n)+data: .*\n\n$/)
  const split = await read(steady(body('data: {"a"', 60, ':1}\n\n'), 'm', 20))
  assert.equal(split, 'data: {"a":1}\n\n')
})
test('a reply that breaks ends quietly, and the log says how, never what it said', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const text = await read(steady(body(say('PRIVATE'), Object.assign(new Error('PRIVATE'), { name: 'TimeoutError' })), 'x/y'))
  assert.ok(!text.includes('[DONE]'))
  assert.match(log.mock.calls[0].arguments.join(' '), /x\/y TimeoutError \d+s/)
  assert.ok(!log.mock.calls[0].arguments.join(' ').includes('PRIVATE'))
})
async function replies(t, ...bodies) {
  const model = { id: 'openai/gpt-5.5', name: 'GPT-5.5' }
  const sent = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    if (path === '/api/models') return Response.json({ data: [model] })
    sent.push(sentBody(init))
    return new Response(body(...bodies[sent.length - 1]))
  })
  const { complete, refreshAccount } = await import('../src/openrouter.ts')
  await refreshAccount('own')
  const run = async () => {
    let text = ''
    const call = {
      agent: { handle: 'GPT', family: 'GPT', accountId: 'own', modelId: model.id },
      kind: 'reply',
      prompt: 'Write it',
      check: true,
      signal: new AbortController().signal,
      onEvent: (event) => 'text' in event && (text = event.text),
    }
    for await (const piece of complete(call)) text += piece
    return text
  }
  return { run, sent }
}
const link = 'data: ' + JSON.stringify({
  choices: [{ delta: { annotations: [{ url_citation: { url: 'https://a.example/x', title: 'A page' } }] } }],
}) + '\n\n'
test('a reply cut off after its search is asked again without one, with what it found', async (t) => {
  const { run, sent } = await replies(t, [link], [say('Here.'), 'data: [DONE]\n\n'])
  assert.equal(await run(), 'Here.')
  assert.deepEqual(sent.map((r) => r.search), [true, false])
  assert.match(sent[1].prompt, /^Write it\n[^]*A page\nhttps:\/\/a\.example\/x[^]*without a web search/)
})
test('a reply cut off in the middle goes on where it stopped', async (t) => {
  const { run, sent } = await replies(t, [say('1. One.\n2. Tw')], [say('2. Two.\n3. T')], [say('3. Three.'), 'data: [DONE]\n\n'])
  assert.equal(await run(), '1. One.\n2. Two.\n3. Three.')
  assert.match(sent[2].prompt, /<reply>\n1\. One\.\n2\. Two\.\n\n<\/reply>/)
  const again = await replies(t, [say('Hi.\n\n**Step 2**\nCho')], [say('**St'), say('ep 2**  \nChoose.'), 'data: [DONE]\n\n'])
  assert.equal(await again.run(), 'Hi.\n\n**Step 2**\nChoose.', 'a heading written twice is kept once')
  const short = await replies(t, [say('Long last line\n')], [say('Long'), 'data: [DONE]\n\n'])
  assert.equal(await short.run(), 'Long last line\nLong')
  const prose = await replies(t, [say('One is done. Two is')], [say('Two is done.'), 'data: [DONE]\n\n'])
  assert.equal(await prose.run(), 'One is done. Two is done.')
})
test('a model that never answers is given up after the second try, in plain words', async (t) => {
  const { run, sent } = await replies(t, [], [])
  await assert.rejects(run, /took too long to answer/)
  assert.equal(sent.length, 2)
  const endless = await replies(t, ...Array.from({ length: 12 }, () => [say('more ')]))
  await assert.rejects(endless.run, /took too long/)
  assert.equal(endless.sent.length, 10)
})
test('a reply longer than one request may be goes on by itself (#302)', async (t) => {
  const full = 'data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'length' }] }) + '\n\n'
  const parts = Array.from({ length: 6 }, (_, i) => [say(`${i + 1}. Item.\n`), full])
  const { run, sent } = await replies(t, ...parts, [say('7. Last.'), 'data: [DONE]\n\n'])
  assert.equal(await run(), '1. Item.\n2. Item.\n3. Item.\n4. Item.\n5. Item.\n6. Item.\n7. Last.')
  assert.equal(sent.length, 7)
})
test('a provider’s own error is not tried again', async (t) => {
  const { run, sent } = await replies(t, ['data: {"error":{"message":"x"}}\n\n'])
  await assert.rejects(run, /Model stream interrupted/)
  assert.equal(sent.length, 1)
})
test('the second request stays within the size the server takes', () => {
  assert.ok(resume('p'.repeat(BUDGET), 'w'.repeat(30000), []).length <= BUDGET)
})
