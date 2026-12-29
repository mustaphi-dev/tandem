import type { Attachment, Turn } from '../../core/types.ts'
import { definition } from '../models.ts'
import { parseTranscript } from './parse.ts'

type Row = { author: string; text: string; model?: string; time?: number | null; simulated?: boolean }
export type Chat = { title: string; messages: Row[] }

export const maxMessages = 1000
export const maxCharacters = 800000

// A person and a model, each named. Anything less is a document, and stays one.
export const isChat = ({ messages }: Chat) =>
  messages.every((m) => m.author) &&
  messages.some((m) => m.author === 'You') &&
  messages.some((m) => m.author !== 'You')

/** The conversation in pasted text, or null when it is any other text. */
export function pastedChat(text: string): Chat | null {
  try {
    const chat = parseTranscript(text).chats[0] as Chat
    // Copying a whole page brings its menu along, above the first speaker.
    const [first] = chat.messages
    if (!first.author && first.text.length < 400) chat.messages.shift()
    return isChat(chat) ? chat : null
  } catch {
    return null
  }
}

/** Reads a chat export. Null when the file is not one, so it can be attached as it is. */
export function readChats(file: File): Promise<Chat[] | null> {
  const zip = /\.zip$/i.test(file.name)
  if (!zip && !/\.(json|md|markdown|txt)$/i.test(file.name)) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./reader.js', import.meta.url), { type: 'module' })
    const fail = (message: string) => (zip ? reject(Error(message)) : resolve(null))
    worker.onmessage = ({ data }) => {
      worker.terminate()
      const chats = ((data.chats || []) as Chat[]).filter(isChat)
      if (chats.length) resolve(chats)
      else fail(data.error || 'No conversations found in this file.')
    }
    worker.onerror = () => {
      worker.terminate()
      fail('Unable to read this file.')
    }
    worker.postMessage(file)
  })
}

export const chatTitle = ({ title, messages }: Chat) =>
  title ||
  messages
    .find((m) => m.author === 'You')!
    .text.replace(/\s+/g, ' ')
    .slice(0, 80)

/** Waits in the message box as one item. `kept` is lower than the total when only the end fits. */
export function chatAttachment(chat: Chat): Extract<Attachment, { kind: 'chat' }> {
  const rows: Row[] = []
  let size = 0
  for (const row of chat.messages.toReversed()) {
    size += row.text.length
    if (rows.length === maxMessages || size > maxCharacters) break
    rows.unshift(row)
  }
  if (!rows.length) throw Error('The last message in this conversation is too long.')
  return {
    kind: 'chat',
    id: crypto.randomUUID().replaceAll('-', '').slice(0, 16),
    name: chatTitle(chat),
    count: rows.length,
    text: JSON.stringify(rows),
  }
}

/** The separate messages a conversation adds to a session when it is sent. */
export function chatTurns(item: { text: string; id: string }, now = Date.now()): Turn[] {
  return (JSON.parse(item.text) as Row[]).map((m) => ({
    id: crypto.randomUUID(),
    author: m.author,
    text: m.text,
    time: m.time ?? now,
    hasOriginalTime: m.time != null,
    manual: true,
    importId: item.id,
    role: m.model || (definition(m.author) ? 'Imported reply' : m.author),
    originalModel: m.model || '',
    simulated: !!m.simulated,
  }))
}
