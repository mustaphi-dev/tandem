import test from 'node:test'
import assert from 'node:assert/strict'
import { tidy } from '../core/runner.ts'
import { readStream } from '../src/openrouter.ts'

const data = (value) => 'data: ' + JSON.stringify(value) + '\n\n'
const stream = (...events) => new Response(events.map(data).join('') + 'data: [DONE]\n\n').body
const cite = (url, title) => ({ type: 'url_citation', url_citation: { url, title, content: 'Extract' } })

test('pages OpenRouter used become links, and unsafe ones are dropped', async () => {
  const seen = []
  const body = stream(
    { choices: [{ delta: { content: 'Kenya hosts.' } }] },
    {
      choices: [
        {
          delta: { annotations: [cite('https://a.example/', 'A'), cite('javascript:alert(1)', 'Bad')] },
        },
      ],
    },
    { choices: [{ delta: { annotations: [cite('https://b.example/')] } }] },
  )
  const text = await Array.fromAsync(readStream(body, (event) => seen.push(event), false))
  assert.deepEqual(text, ['Kenya hosts.'])
  assert.deepEqual(
    seen.flatMap((e) => e.sources.map((s) => [s.title, s.url])),
    [
      ['A', 'https://a.example/'],
      ['https://b.example/', 'https://b.example/'],
    ],
  )
})

test('another account cannot pose as Tandem’s own search', async () => {
  const seen = []
  const body = stream({
    tandem: { search: 'x', sources: [{ title: 'A', url: 'https://a.example', snippet: '' }] },
  })
  await Array.fromAsync(readStream(body, (event) => seen.push(event), false))
  assert.deepEqual(seen, [])
})

test('what a model writes around a tool call is not shown', () => {
  assert.equal(tidy('<thinking>I should search.</thinking>\n\nKenya.').trim(), 'Kenya.')
  assert.equal(tidy('<thinking>I should').trim(), '')
  assert.equal(tidy('Let me check.\n<｜DSML｜function_calls\n\nKenya.'), 'Let me check.\n\n\nKenya.')
  assert.equal(
    tidy('Kenya【https://en.wikipedia.org/wiki/AFCON】.'),
    'Kenya ([en.wikipedia.org](https://en.wikipedia.org/wiki/AFCON)).',
  )
  assert.equal(tidy('Kenya【4†L1-L5】.'), 'Kenya.')
  // A reply about the tag itself keeps it.
  assert.equal(tidy('Use the <thinking> tag.'), 'Use the <thinking> tag.')
})
