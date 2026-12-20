import { exampleData } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync, crc32 } from 'node:zlib'
import { parseTranscript } from '../src/imports/parse.ts'
import { linkInfo, readSource, readLink, shareGuide } from '../src/imports/sources.js'
import {
  makeSession,
  reviewRows,
  markDuplicates,
  selectedStats,
  exportTranscript,
} from '../src/imports/session.js'
import { latest, dirty, consolidate, manualPrompt } from '../src/workspace.js'

const one = (text, file) => parseTranscript(text, file).chats[0]
const pairs = (chat) => chat.messages.map((m) => [m.author, m.text])
const chatGPT = {
  title: 'Holiday',
  current_node: 'answer',
  mapping: {
    answer: {
      parent: 'you',
      message: {
        author: { role: 'assistant' },
        content: { parts: ['Selected answer'] },
        metadata: { model_slug: 'gpt-4o' },
        create_time: 1735689601,
      },
    },
    other: {
      parent: 'you',
      message: { author: { role: 'assistant' }, content: { parts: ['Regenerated branch'] } },
    },
    you: {
      parent: 'hidden',
      message: {
        author: { role: 'user' },
        content: { parts: [{ content_type: 'image_asset_pointer' }, 'Question'] },
        create_time: 1735689600,
      },
    },
    hidden: {
      parent: 'root',
      message: {
        author: { role: 'user' },
        content: { parts: ['Private instructions'] },
        metadata: { is_visually_hidden_from_conversation: true },
      },
    },
    root: { parent: null, message: { author: { role: 'system' }, content: { parts: ['Do not show'] } } },
  },
}
const claude = {
  name: 'Weekend',
  chat_messages: [
    { sender: 'human', text: 'My itinerary', created_at: '2025-01-01T00:00:00Z' },
    {
      sender: 'assistant',
      text: '',
      content: [
        { type: 'thinking', text: 'Private notes' },
        { type: 'text', text: 'Suggested ideas' },
        { type: 'tool_use', text: 'Tool' },
      ],
    },
  ],
}
test('ChatGPT active branch excludes alternate answers, system, images and hidden context', () => {
  const chat = one(JSON.stringify(chatGPT))
  assert.deepEqual(pairs(chat), [
    ['You', 'Question'],
    ['GPT', 'Selected answer'],
  ])
  assert.equal(chat.messages[1].model, 'gpt-4o')
  assert.equal(chat.messages[0].time, 1735689600000)
})
test('Cyclic or missing ChatGPT parents do not hang or import partial history', () => {
  for (const key of ['answer', 'not-found']) {
    const broken = structuredClone(chatGPT)
    broken.mapping.you.parent = key
    assert.throws(() => one(JSON.stringify(broken)), /circular/)
    assert.equal(parseTranscript(JSON.stringify([broken, claude])).skipped, 1)
  }
})
test('A multi-chat JSON file supports Claude blocks, ChatGPT and a single chat selection', () => {
  const { chats } = parseTranscript(JSON.stringify([chatGPT, claude]))
  assert.equal(chats.length, 2)
  assert.equal(chats[1].title, 'Weekend')
  assert.deepEqual(pairs(chats[1]), [
    ['You', 'My itinerary'],
    ['Claude', 'Suggested ideas'],
  ])
  assert.equal(chats[1].messages[0].time, chats[0].messages[0].time)
})
test('Generic arrays and named assistants keep speaker, order and text', () => {
  const thread = one(
    JSON.stringify([
      { role: 'human', content: 'Question' },
      { role: 'assistant', content: 'Answer' },
      { role: 'Gemini', content: 'Another answer' },
    ]),
  )
  assert.deepEqual(
    reviewRows(thread, 'Claude').map((m) => m.author),
    ['You', 'Claude', 'Gemini'],
  )
})
test('Pasted UI labels, bold speaker prefixes and Markdown headings are parsed', () => {
  const thread = one(
    '# Pilot\r\nYou said:\r\nHi\r\nChatGPT said:\r\nOne\r\n**You:** What else?\r\n### Claude\r\nTwo',
  )
  assert.equal(thread.title, 'Pilot')
  assert.deepEqual(pairs(thread), [
    ['You', 'Hi'],
    ['GPT', 'One'],
    ['You', 'What else?'],
    ['Claude', 'Two'],
  ])
})
test('Claude UI labels and versioned models retain the correct speaker', () => {
  const thread = one(
    'You wrote: Test\nClaude said: Sure\nClaude Opus 4.5: Another answer\nClaude replied:\nMore',
  )
  assert.deepEqual(pairs(thread), [
    ['You', 'Test'],
    ['Claude', 'Sure'],
    ['Claude Opus 4.5', 'Another answer'],
    ['Claude', 'More'],
  ])
})
test('Code samples cannot introduce extra turns', () => {
  const transcript = one(
    'User: explain\nAssistant: Sample\n```text\nYou: fake\nClaude: fake\n```\n\nReal reply.',
  )
  assert.equal(transcript.messages.length, 2)
  assert.match(transcript.messages[1].text, /Claude: fake/)
})
test('One unlabelled pasted reply keeps all Markdown', () => {
  const md = '# Title\n\n## Plan\n- One\n- Two'
  const rows = reviewRows(one(md), 'Claude')
  assert.equal(rows[0].author, 'Claude')
  assert.equal(rows[0].text, md)
})
test('Tandem Markdown imports only messages and preserves simulation labels', () => {
  const text =
    '# Roadmap\n\n## Shared context\nbrief — do this\n\n## Conversation\n\n### You\nWhat now?\n\n### GPT · Engineer (simulated)\nBuild.\n\n### Claude (imported)\nTest it.\n\n## Synthesis\n\nDo not duplicate.'
  const chat = one(text, 'example.md')
  assert.deepEqual(pairs(chat), [
    ['You', 'What now?'],
    ['GPT', 'Build.'],
    ['Claude', 'Test it.'],
  ])
  assert.equal(chat.messages[1].simulated, true)
})
test('Malformed, irrelevant or empty exports produce actionable errors', () => {
  assert.throws(() => one('{oops', 'bad.json'), /incomplete/)
  assert.throws(() => one('{"account":"ignore"}'), /No conversation/)
  assert.throws(() => one('\uFEFF \r\n'), /No text/)
  assert.throws(() => one('<!doctype html><html>'), /web page/)
})
test('Appending detects repeated imports and preserves existing work', () => {
  const db = exampleData(),
    target = db.sessions[0],
    version = latest(target)
  const rows = reviewRows(one('You: Include timetables\nClaude: Use local times.'), 'GPT')
  const options = { target, rows, title: 'Ignored', source: { kind: 'paste', label: 'Pasted text' } }
  const next = makeSession(options)
  assert.equal(target.messages.length + 2, next.messages.length)
  assert.equal(next.title, target.title)
  assert.equal(latest(next), version)
  assert.ok(dirty(next))
  assert.match(consolidate(next), /Use local times/)
  assert.match(manualPrompt(next, 'GPT'), /Claude \(imported\)/)
  markDuplicates(rows, next)
  assert.equal(selectedStats(rows).count, 0)
  markDuplicates(rows, null)
  assert.equal(selectedStats(rows).count, 2)
})
test('Selection and corrected authors leave existing sessions unchanged', () => {
  const db = exampleData(),
    snapshot = JSON.stringify(db)
  const rows = reviewRows(one('You: Start\nGPT: Skip this\nClaude: Selected'), 'GPT')
  rows[1].chosen = false
  rows[2].author = 'GPT'
  const options = { target: null, rows, title: 'New chat', source: { kind: 'file', label: 'history.txt' } }
  const imported = makeSession(options)
  assert.equal(JSON.stringify(db), snapshot)
  assert.deepEqual(pairs(imported), [
    ['You', 'Start'],
    ['GPT', 'Selected'],
  ])
  assert.equal(imported.context.brief, '')
  assert.notEqual(imported.id, db.active)
  assert.equal(imported.messages[1].manual, true)
})
test('Transcript JSON round trip preserves dates, turns and simulation provenance', () => {
  const original = exampleData().sessions[0],
    thread = one(exportTranscript(original))
  assert.deepEqual(pairs(thread), pairs(original))
  assert.ok(thread.messages[1].simulated)
  assert.equal(thread.messages[0].time, original.messages[0].time)
})
test('Consumer links are never fetched automatically and private chat URLs are rejected', async () => {
  const link = 'https://chatgpt.com/share/abcdef-123456?unused=yes'
  assert.equal(linkInfo(link).url, 'https://chatgpt.com/share/abcdef-123456')
  assert.equal(linkInfo('https://claude.ai/share/01234567-abcd').provider, 'Claude')
  let requested = false
  await assert.rejects(
    () =>
      readLink(link, () => {
        requested = true
      }),
    /Open the shared/,
  )
  assert.equal(requested, false)
  for (const bad of [
    'https://chatgpt.com/c/abc',
    'https://claude.ai/chat/abc',
    'http://a.com/file.txt',
    'javascript:alert(1)',
    'https://127.0.0.1/file.md',
    'https://name:secret@a.com/file.json',
  ]) {
    assert.throws(() => linkInfo(bad))
  }
})
test('Share links are classified per provider and ask for a copy and paste', () => {
  for (const [link, provider, name] of [
    ['https://chatgpt.com/share/abcdef-123456', 'GPT', 'ChatGPT'],
    ['https://chat.openai.com/share/abcdef-123456', 'GPT', 'ChatGPT'],
    ['https://claude.ai/share/01234567-abcd-4ef0-9876-0123456789ab', 'Claude', 'Claude'],
  ]) {
    const info = linkInfo(link)
    assert.equal(info.kind, 'share')
    assert.equal(info.provider, provider)
    const guide = shareGuide(info)
    assert.equal(guide.name, name)
    assert.equal(guide.lead, `${name} doesn't let other apps read shared chats, so copy the messages yourself.`)
    assert.equal(guide.privacy, "Tandem doesn't open this link. Selected messages are saved to your workspace.")
  }
  assert.equal(shareGuide({ provider: 'Gemini' }).name, 'Gemini')
  assert.doesNotMatch(shareGuide({ provider: 'Gemini' }).lead, /undefined/)
})
test('Review stays disabled until share messages are pasted', () => {
  const info = linkInfo('https://claude.ai/share/01234567-abcd')
  for (const text of [undefined, '', '  \n ', 'https://claude.ai/share/01234567-abcd', ' https://x.org/a '])
    assert.equal(shareGuide(info, text).ready, false, JSON.stringify(text))
  assert.equal(shareGuide(info, 'User: hi\nClaude: hello').ready, true)
  assert.equal(shareGuide(info, 'See https://claude.ai/share/x for more').ready, true)
})
test('Explicit raw file downloads omit cookies, reject redirects and validate content', async () => {
  const link = 'https://files.example.org/shared.md'
  const result = await readLink(link, (url, opts) => {
    assert.equal(opts.credentials, 'omit')
    assert.equal(opts.redirect, 'error')
    return new Response('You: Test\nGPT: Pass')
  })
  assert.deepEqual(pairs(result.chats[0]), [
    ['You', 'Test'],
    ['GPT', 'Pass'],
  ])
  await assert.rejects(
    () => readLink(link, () => new Response('Sign in', { headers: { 'Content-Type': 'text/html' } })),
    /webpage/,
  )
  await assert.rejects(
    () =>
      readLink(link, () => {
        throw new Error('CORS')
      }),
    /browser download/,
  )
})
function zip(path, body) {
  const name = Buffer.from(path),
    file = Buffer.from(body),
    data = deflateRawSync(file)
  const head = Buffer.alloc(30),
    dir = Buffer.alloc(46),
    end = Buffer.alloc(22)
  head.writeUInt32LE(0x04034b50)
  head.writeUInt16LE(8, 8)
  head.writeUInt32LE(crc32(file), 14)
  head.writeUInt32LE(data.length, 18)
  head.writeUInt32LE(file.length, 22)
  head.writeUInt16LE(name.length, 26)
  dir.writeUInt32LE(0x02014b50)
  head.copy(dir, 6, 4, 30)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(dir.length + name.length, 12)
  end.writeUInt32LE(head.length + name.length + data.length, 16)
  return new File([head, name, data, dir, name, end], 'history.zip')
}
test('ZIP only reads recognised conversation files and rejects malformed archives', async () => {
  const file = zip('export/conversations-001.json', JSON.stringify([claude, chatGPT]))
  const result = await readSource({ type: 'file', file })
  assert.equal(result.chats.length, 2)
  await assert.rejects(
    () => readSource({ type: 'file', file: zip('account.json', '{}') }),
    /No conversations/,
  )
  await assert.rejects(
    () => readSource({ type: 'file', file: new File(['invalid'], 'example.zip') }),
    /archive/,
  )
})
