import { exampleData } from './example-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync, crc32 } from 'node:zlib'
import { parseTranscript } from '../src/imports/parse.ts'
import { readSource } from '../src/imports/sources.js'
import { exportTranscript } from '../src/imports/session.js'
import { chatAttachment, chatTurns, maxMessages, pastedChat } from '../src/imports/chat.ts'
import { buildPrompt } from '../core/prompt.ts'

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
test('Transcript JSON round trip preserves dates, turns and simulation provenance', () => {
  const original = exampleData().sessions[0],
    thread = one(exportTranscript(original))
  assert.deepEqual(pairs(thread), pairs(original))
  assert.ok(thread.messages[1].simulated)
  assert.equal(thread.messages[0].time, original.messages[0].time)
})
test('A copied page can say "responded"', () => {
  assert.deepEqual(pairs(one('You said: Hi\nClaude responded:\nHello')), [
    ['You', 'Hi'],
    ['Claude', 'Hello'],
  ])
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
  const result = await readSource(file)
  assert.equal(result.chats.length, 2)
  await assert.rejects(() => readSource(zip('account.json', '{}')), /No conversations/)
  await assert.rejects(() => readSource(new File(['invalid'], 'example.zip')), /archive/)
})
test('only text with a named person and a named model counts as a conversation', () => {
  assert.ok(pastedChat('You said:\nHi\nChatGPT said:\nHello'))
  for (const text of ['# Plan\n\nJust notes', 'You: one\nYou: two', 'Claude: only a reply', '{oops', ''])
    assert.equal(pastedChat(text), null, text)
  const page = pastedChat('Skip to content\nShare\nYou said:\nHi\nChatGPT said:\nHello')
  assert.deepEqual(pairs(page), [
    ['You', 'Hi'],
    ['GPT', 'Hello'],
  ])
  assert.equal(pastedChat('Real writing. '.repeat(40) + '\nYou: Hi\nClaude: Hello'), null)
})
test('a sent conversation becomes separate imported messages that models can read', () => {
  const item = chatAttachment(pastedChat('You: Include timetables\nClaude: Use local times.'))
  assert.equal(item.count, 2)
  const turns = chatTurns(item)
  assert.deepEqual(pairs({ messages: turns }), [
    ['You', 'Include timetables'],
    ['Claude', 'Use local times.'],
  ])
  assert.ok(turns.every((m) => m.manual === true && m.importId === item.id))
  const s = exampleData().sessions[0]
  s.messages.push(...turns)
  assert.match(buildPrompt(s, s.team[0]), /Claude \(imported\) — Use local times/)
})
test('a conversation over the limit keeps its latest messages', () => {
  const messages = Array.from({ length: maxMessages + 5 }, (_, i) => ({
    author: i % 2 ? 'GPT' : 'You',
    text: 'Message ' + i,
  }))
  const item = chatAttachment({ title: 'Long', messages })
  assert.equal(item.count, maxMessages)
  assert.equal(chatTurns(item).at(-1).text, 'Message ' + (maxMessages + 4))
})
