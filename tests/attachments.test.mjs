import test from 'node:test'
import assert from 'node:assert/strict'
import { sentBody } from './sent-body.mjs'
import { pairedSession } from './example-fixture.mjs'
import {
  readAttachment,
  chartData,
  linkAttachment,
  textAttachment,
  maxPhotos,
  maxText,
  tooMuch,
  pasteKind,
  imageInputs,
  turnMarkdown,
} from '../core/attachments.ts'
import { pruneImages } from '../core/images.ts'
import { recipients, runRound } from '../core/runner.ts'
import { BUDGET, buildPrompt, excerpt } from '../core/prompt.ts'
import { isUntouched, sessionMarkdown } from '../src/session.ts'
import { portableMarkdown } from '../src/images.ts'
import { exportTranscript } from '../src/imports/session.js'
import { freshSession } from '../src/workspace.js'
import { refreshAccount, supportsImages, complete } from '../src/openrouter.ts'

const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/abYAAAAASUVORK5CYII='
const photo = { id: '0123456789abcdef', kind: 'image', name: 'View.png' }
const signal = new AbortController().signal

test('URL attachments are web references without embedded credentials', () => {
  const item = linkAttachment(' https://www.example.org/report?a=1 ')
  assert.equal(item.name, 'example.org')
  assert.equal(item.url, 'https://www.example.org/report?a=1')
  for (const invalid of [
    'file:///home/me',
    'javascript:alert(1)',
    'data:text/html,hello',
    'https://me:pass@site.org',
    'example.org',
  ]) {
    assert.throws(() => linkAttachment(invalid))
  }
})
test('regular uploads preview tabular data when possible and retain other tables as files', async () => {
  const source = 'Month,Sales,Teams\r\n"July, UK",45,1\r\n"Aug ""A""",-8,2\r\n'
  const { item } = await readAttachment(new File([source], 'sales.CSV'), async () => {
    throw Error('Not an image')
  })
  assert.equal(item.kind, 'chart')
  assert.equal(item.text, source)
  assert.deepEqual(chartData(item.text), {
    label: 'Sales',
    points: [
      { label: 'July, UK', value: 45 },
      { label: 'Aug "A"', value: -8 },
    ],
  })
  assert.deepEqual(
    chartData('A\t0\nB\t4').points.map((p) => p.value),
    [0, 4],
  )
  for (const bad of ['header,abc', '"open,4', 'jan,2\nfeb,N/A', 'A,2\nB', 'a,3\n'.repeat(1001)]) {
    assert.throws(() => chartData(bad))
    const file = textAttachment('data.csv', bad)
    assert.equal(file.kind, 'file')
    assert.equal(file.text, bad)
  }
})
test('files must be supported, nonempty and bounded, and photos pass through the raster encoder', async () => {
  const { item } = await readAttachment(new File(['Notes'], 'plan.md'))
  assert.equal(item.text, 'Notes')
  for (const f of [
    new File([''], 'empty.md'),
    new File(['x\0'], 'nul.txt'),
    new File(['bin'], 'binary.exe'),
    new File([Uint8Array.of(255)], 'bad.txt'),
  ]) {
    await assert.rejects(readAttachment(f))
  }
  // Too long for one file: the start is kept, also when the cut falls inside a character.
  const { item: long } = await readAttachment(new File(['é' + '😀'.repeat(maxText)], 'huge.txt'))
  assert.equal(long.name, 'Start of huge.txt')
  assert.equal(long.text.length, maxText)
  assert.equal(tooMuch(Array(maxPhotos).fill(photo)), undefined)
  assert.match(tooMuch(Array(maxPhotos + 1).fill(photo)), /20 photos/)
  assert.equal(tooMuch(Array(4).fill({ kind: 'file', text: 'a'.repeat(maxText) })), undefined)
  assert.match(tooMuch(Array(4).fill({ kind: 'file', text: '語'.repeat(maxText) })), /too big together/)
  const { item: image, data } = await readAttachment(
    new File(['raw'], 'test.png', { type: 'image/png' }),
    async () => png,
  )
  assert.equal(image.kind, 'image')
  assert.equal(data, png)
  assert.ok(!JSON.stringify(image).includes('base64'))
})
test('pending and sent images survive pruning while removed drafts are cleaned up', () => {
  const s = freshSession()
  assert.equal(isUntouched(s), true)
  s.attachments = [photo]
  s.images = { [photo.id]: '', aaaaaaaaaaaaaaaa: png }
  assert.equal(isUntouched(s), false)
  pruneImages(s)
  assert.deepEqual(Object.keys(s.images), [photo.id])
  s.messages.push({ author: 'You', text: '', attachments: s.attachments })
  delete s.attachments
  pruneImages(s)
  assert.deepEqual(imageInputs(s, s.messages[0]), ['/api/images/' + s.id + '/' + photo.id])
  delete s.images[photo.id]
  assert.throws(() => imageInputs(s, s.messages[0]), /unavailable/)
})
test('an attachment-only turn reaches every selected model once and photos stay out of subsequent requests', async () => {
  const s = pairedSession(),
    calls = []
  s.team.forEach((a) => (a.accountId = 'personal'))
  s.images = { [photo.id]: png }
  s.attachments = [
    photo,
    textAttachment('one.md', '@Unknown should not be routed'),
    linkAttachment('https://example.org'),
  ]
  const speakers = recipients(s, '')
  assert.deepEqual(
    speakers.map((a) => a.handle),
    ['GPT', 'Claude'],
  )
  s.messages.push({ author: 'You', text: '', attachments: s.attachments })
  delete s.attachments
  const runner = {
    signal,
    live: async function* (call) {
      calls.push(call)
      yield 'Review.'
    },
  }
  s.messages.push(...(await runRound(s, speakers, runner)))
  assert.equal(calls.length, 2)
  for (const call of calls) {
    assert.deepEqual(call.images, [png])
    assert.match(call.prompt, /@Unknown/)
    assert.match(call.prompt, /example\.org/)
    assert.doesNotMatch(call.prompt, /base64/)
  }
  s.messages.push({ author: 'You', text: 'What next?' })
  await runRound(s, speakers, runner)
  assert.equal(calls.length, 4)
  assert.ok(calls.slice(2).every((call) => call.images === undefined))
})
test('large attachments share the prompt budget and retain the current instruction', () => {
  const s = pairedSession()
  s.context.brief = 'b'.repeat(7000)
  s.messages.push(
    { author: 'You', text: 'Earlier context '.repeat(600) },
    {
      author: 'You',
      text: 'Compare these reports',
      attachments: Array.from({ length: 6 }, (_, i) =>
        textAttachment('Source' + i + '.txt', 'q'.repeat(48000) + 'End' + i),
      ),
    },
  )
  const prompt = buildPrompt(s, s.team[0])
  assert.ok(prompt.length <= BUDGET)
  assert.match(prompt, /Compare these reports/)
  for (let i = 0; i < 6; i++) {
    assert.ok(prompt.includes('Source' + i + '.txt'))
    assert.ok(prompt.includes('End' + i))
  }
})
test('a file too long for a model gives the parts that match the question, and says so (#315)', () => {
  const part = (i) => ('Section ' + i + '. Desks are cleaned on Mondays. ').repeat(40) + '\n'
  const parts = Array.from({ length: 300 }, (_, i) => part(i))
  parts[150] = 'Staff on probation can be terminated with nine days’ notice.\n'
  parts[299] = 'Signed in Leeds.'
  const attachments = [textAttachment('Handbook.txt', parts.join('')), textAttachment('Note.txt', 'Short note.')]
  const s = pairedSession()
  s.messages.push({ id: 'a', author: 'You', text: 'How much notice for a termination on probation?', attachments })
  const now = buildPrompt(s, s.team[0])
  // The same file is still there for a question about it later.
  s.messages.push({ id: 'b', author: s.team[1].handle, text: 'Nine days.' })
  s.messages.push({ id: 'c', author: 'You', text: 'Who can be terminated during probation?' })
  for (const prompt of [now, buildPrompt(s, s.team[0])]) {
    assert.ok(prompt.length <= BUDGET)
    assert.match(prompt, /Too long to give you whole[^]*Handbook\.txt[^]*\[…\][^]*nine days’ notice[^]*Signed in Leeds/)
    assert.match(prompt, /Note\.txt\]\nShort note\./)
  }
  // Without words to look for, the parts come from all over the file.
  const spread = excerpt(parts.join(''), 20000, '')
  assert.ok(spread.length <= 20000)
  for (const from of [60, 120, 180, 240]) assert.match(spread, new RegExp('Section (' + Array.from({ length: 60 }, (_, i) => from + i).join('|') + ')\\.'))
})
test('attachments carry through to synthesis, Markdown and transcript downloads', async () => {
  const s = freshSession()
  s.images = { [photo.id]: png }
  const text = 'a' + String.fromCharCode(96).repeat(3) + 'b'
  s.messages.push({
    author: 'You',
    text: '',
    attachments: [photo, textAttachment('Note.md', text), linkAttachment('https://example.org')],
  })
  const body = turnMarkdown(s.messages[0])
  assert.ok(body.includes('![View.png](images/' + photo.id + ')'))
  assert.ok(body.includes(text))
  assert.ok(body.includes('<https://example.org/>'))
  const exported = await portableMarkdown(s, undefined, sessionMarkdown(s))
  assert.ok(exported.includes(png))
  const transcript = JSON.parse(exportTranscript(s)).messages[0].content
  assert.ok(transcript.includes('View.png') && transcript.includes(text))
})
test('the client only forwards photos to a vision model on its own account', async (t) => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/models')
      return Response.json({
        data: [
          { id: 'google/vision', architecture: { input_modalities: ['text', 'image'] } },
          { id: 'google/text' },
        ],
      })
    requests.push(sentBody(options))
    return new Response('data: [DONE]\n\n')
  })
  await refreshAccount('pictures')
  const agent = { accountId: 'pictures', modelId: 'google/vision', handle: 'Visual' }
  const call = { agent, images: [png], signal, kind: 'reply', prompt: 'Read the scan.' }
  assert.equal(supportsImages(agent), true)
  assert.equal(supportsImages(agent, 20), !agent.modelId.startsWith('mistralai/'))
  assert.equal(supportsImages({ ...agent, accountId: 'other' }), false)
  await Array.fromAsync(complete(call))
  assert.deepEqual(requests[0].images, [png])
  await assert.rejects(
    Array.fromAsync(complete({ ...call, agent: { ...agent, modelId: 'google/text' } })),
    /does not support photos/,
  )
  assert.equal(requests.length, 1)
})

test('a paste becomes a file only when it is long, or a link to a file Tandem can read', () => {
  for (const [text, kind] of [
    ['A short note', null],
    ['x'.repeat(4000), null],
    ['x'.repeat(4001), 'file'],
    ['https://github.com/withastro/astro', 'github'],
    [' https://github.com/withastro/astro/blob/main/README.md\n', 'github'],
    ['https://raw.githubusercontent.com/a/b/main/c.md', 'github'],
    ['https://github.com/withastro/astro/issues/12', null],
    ['https://docs.google.com/document/d/abc/edit', 'drive'],
    ['https://drive.google.com/file/d/abc/view', 'drive'],
    ['https://drive.google.com/drive/my-drive', null],
    ['https://chatgpt.com/share/abc', 'chat'],
    ['https://claude.ai/share/abc', 'chat'],
    ['https://www.kimi.com/share/abc', 'chat'],
    ['https://g.co/gemini/share/abc', 'chat'],
    ['https://g.co/maps', null],
    ['https://example.com/post', null],
    ['https://github.com.evil.test/a/b', null],
    ['http://github.com/a/b', null],
    ['See https://github.com/a/b', null],
    ['https://', null],
  ])
    assert.equal(pasteKind(text), kind, text.slice(0, 60))
})

test('a full-size document fits in one prompt', () => {
  const s = pairedSession()
  const text = 'start ' + 'x'.repeat(49980) + ' end'
  s.messages = [
    { author: 'You', text: 'Summarise this', attachments: [textAttachment('report.txt', text)] },
  ]
  const prompt = buildPrompt(s, s.team[0])
  assert.ok(prompt.includes(text) && prompt.length <= BUDGET)
})
