type ChatExport = {
  mapping?: Record<string, { parent?: string; message?: RawMessage }>
  current_node?: string
  chat_messages?: RawMessage[]
  messages?: RawMessage[]
  title?: string
  name?: string
  format?: string
}
type RawMessage = {
  author?: { role?: unknown } | string
  metadata?: { model_slug?: unknown; is_visually_hidden_from_conversation?: boolean }
  channel?: string
  create_time?: unknown
  [key: string]: unknown
}
type Label = { author: string; time: null; simulated?: boolean }
// Import boundary. Only text, display names, dates and explicit source labels
// cross into a session. Never reuse IDs, HTML, tools or instructions from exports.
const string = (value: unknown) => (typeof value === 'string' ? value : '')
const clean = (value: unknown) =>
  string(value)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
const name = (value: unknown) =>
  clean(value)
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .trim()
    .slice(0, 72)
const shorthand = /^(?:assistant|ai|bot|model)$/i
const user = /^(?:user|you|human|me)$/i
const nonChat = /^(?:system|developer|tool|function|computer|metadata|control|context)$/i
export function speaker(value: unknown, fallback = 'GPT') {
  const who = name(value)
  if (user.test(who)) return 'You'
  if (!who || shorthand.test(who)) return fallback
  if (/^(?:chatgpt|openai|gpt)$/i.test(who)) return 'GPT'
  if (/^claude$/i.test(who)) return 'Claude'
  return who
}
export function timestamp(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  if (!String(value).trim()) return null
  let time = Number(value)
  if (Number.isFinite(time)) {
    if (time < 1e11) time *= 1000
  } else time = Date.parse(String(value))
  return Number.isFinite(new Date(time).getTime()) ? time : null
}
function textOf(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value))
    return value
      .map((block) => {
        if (typeof block === 'string') return block
        if (!block || ![undefined, 'text', 'input_text', 'output_text'].includes(block.type)) return ''
        return string(block.text) || string(block.text?.value)
      })
      .filter(Boolean)
      .join('\n')
  if (!value || typeof value !== 'object') return ''
  const obj = value as { content_type?: string; parts?: unknown[]; text?: string }
  if (obj.content_type && !['text', 'multimodal_text'].includes(obj.content_type)) return ''
  return Array.isArray(obj.parts) ? textOf(obj.parts) : string(obj.text)
}
function readMessage(m: RawMessage, provider?: string) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return
  const rawRole = name(
    (typeof m.author === 'object' && m.author?.role) || m.role || m.sender || m.author || m.speaker,
  )
  if (
    !rawRole ||
    nonChat.test(rawRole) ||
    m.metadata?.is_visually_hidden_from_conversation ||
    (m.recipient && m.recipient !== 'all') ||
    ['analysis', 'commentary'].includes(m.channel || '')
  )
    return
  const text = clean(textOf(m.content)) || clean(m.text) || clean(m.message)
  if (!text) return
  const model = name(m.metadata?.model_slug || m.model)
  const author = speaker(
    rawRole,
    provider || (/^claude/i.test(model) ? 'Claude' : /^(gpt|o\d)/i.test(model) ? 'GPT' : ''),
  )
  return {
    author,
    text,
    model: user.test(rawRole) ? '' : model,
    time: timestamp(m.create_time ?? m.created_at ?? m.timestamp ?? m.time),
    simulated: m.simulated === true,
  }
}

// Trace the displayed ChatGPT branch rather than interleaving regenerations.
function branch(chat: ChatExport) {
  const tree = chat.mapping
  if (!tree || typeof tree !== 'object' || Array.isArray(tree)) return []
  const keys = Object.keys(tree)
  let key = chat.current_node
  if (key == null) {
    const parents = new Set(keys.map((k) => tree[k]?.parent))
    const leaves = keys.filter((k) => !parents.has(k))
    key = leaves
      .sort(
        (a, b) =>
          (timestamp(tree[a]?.message?.create_time) || 0) - (timestamp(tree[b]?.message?.create_time) || 0),
      )
      .at(-1)
  }
  const seen = new Set(),
    messages = []
  while (key != null) {
    if (typeof key !== 'string' || !Object.hasOwn(tree, key) || seen.has(key))
      throw new Error(
        'This ChatGPT conversation has an incomplete or circular history. Try another export or paste its text.',
      )
    seen.add(key)
    const node: { message?: RawMessage; parent?: string } = tree[key]
    if (node?.message) messages.push(node.message)
    key = node?.parent
  }
  return messages.reverse()
}
function fromObject(chat: ChatExport) {
  const history = chat?.mapping ? branch(chat) : (chat?.chat_messages ?? chat?.messages)
  if (!Array.isArray(history)) return
  const type = chat.mapping
    ? 'ChatGPT'
    : chat.chat_messages
      ? 'Claude'
      : chat.format === 'tandem-transcript-v1'
        ? 'Tandem'
        : 'JSON'
  const source = chat.mapping ? 'GPT' : chat.chat_messages ? 'Claude' : undefined
  const messages = history.map((m) => readMessage(m, source)).filter(Boolean)
  if (!messages.length) return
  return {
    title: name(chat.title || chat.name),
    type,
    messages,
    skipped: history.length - messages.length,
    branch: !!chat.mapping,
    inferred: !!chat.mapping && !chat.current_node,
  }
}
function parseJSON(text: string) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(
      'This JSON is incomplete or invalid. Choose a conversation export or paste the chat as plain text.',
    )
  }
  const root = data?.conversations ?? data
  const list = Array.isArray(root) ? root : [root]
  const multi = list.some(
    (c) => c?.mapping || Array.isArray(c?.messages) || Array.isArray(c?.chat_messages),
  )
  const items = multi ? list : [{ messages: list }]
  let issue
  const chats = []
  for (const item of items) {
    try {
      const chat = fromObject(item)
      if (chat) chats.push(chat)
    } catch (error) {
      issue = error
    }
  }
  if (!chats.length)
    throw (
      issue ||
      new Error(
        'No conversation text found. Choose a ChatGPT or Claude conversation export, or JSON with messages containing role and content.',
      )
    )
  return { chats, skipped: items.length - chats.length }
}

// Recognise chat transcripts, not arbitrary Markdown headings. A speaker-like
// line in a fenced code sample is content, never a message boundary.
const label =
  /^(?:#{1,6}\s+)?(?:\*\*|__)?(you|me|human|user|assistant|ai|bot|model|chatgpt|gpt|claude|gemini|copilot|grok|perplexity|deepseek|mistral|llama|qwen|kimi|sonar|minimax|gemma|command|glm|nova|phi|codex|gpt-[\w.-]+|claude(?:[- ](?:opus|sonnet|haiku|\d[\w.]*)){1,5})(?:\s+(?:said|wrote|replied|responded))?(?:\*\*|__)?\s*(?:(?:[:：](?:\*\*|__)?|[—–]\s)\s*(.*))?$/i
const tandemLabel = /^### (You|GPT|Claude|[^·\n]{1,72}?)(?: · (.*?))? (?:\((imported|simulated|live)\))$/i
function parseText(text: string) {
  const lines = text.split('\n')
  const tandem =
    lines.includes('## Shared context') &&
    lines.includes('## Conversation') &&
    lines.includes('## Synthesis')
  let title = '',
    draft: string[] = [],
    current: Label | null = null,
    fence = '',
    skipped = 0
  const messages: (Label & { text: string })[] = []
  if (tandem) {
    title = name(lines[0].replace(/^#\s+/, ''))
    lines.splice(lines.lastIndexOf('## Synthesis'))
    lines.splice(0, lines.indexOf('## Conversation') + 1)
  }
  function flush() {
    const body = draft.join('\n').trim()
    draft = []
    if (current) {
      if (body) messages.push({ ...current, text: body })
      else skipped++
    } else if (body) {
      if (/^# [^\n]+$/.test(body)) title = name(body.slice(2))
      else messages.push({ author: '', text: body, time: null })
    }
  }
  for (const raw of lines) {
    const line = raw.trim(),
      marker = line.match(/^([`]{3,}|~{3,})/)?.[1]
    if (marker) {
      if (!fence) fence = marker
      else if (marker[0] === fence[0] && marker.length >= fence.length && line === marker) fence = ''
      draft.push(raw)
      continue
    }
    if (fence || /^(?:\t| {4})/.test(raw)) {
      draft.push(raw)
      continue
    }
    const original = tandem ? line.match(tandemLabel) : null
    const match = tandem ? (line === '### You' ? ['', 'You'] : null) : line.match(label)
    if (!match && !original) {
      draft.push(raw)
      continue
    }
    flush()
    const rawName = (original || match)![1]
    current = { author: speaker(rawName, ''), time: null, simulated: original?.[3] === 'simulated' }
    if (match?.[2]) draft.push(match[2])
  }
  if (!current && !tandem)
    return {
      chats: [{ messages: [{ author: '', text, time: null }], type: 'Text', title: '', skipped: 0 }],
      skipped: 0,
    }
  flush()
  if (!messages.length)
    throw new Error('These speaker labels have no messages. Add the conversation text and try again.')
  return { chats: [{ title, type: tandem ? 'Tandem' : 'Transcript', messages, skipped }], skipped: 0 }
}
export function parseTranscript(raw: string, filename = '') {
  const text = clean(raw)
  if (!text) throw new Error('No text found. Paste a conversation or select a different file.')
  if (text.includes('\0') || /^<(?:!doctype\s+html|html\b)/i.test(text))
    throw new Error(
      'This looks like a web page or binary file. Use the conversation JSON, Markdown or plain text instead.',
    )
  const json =
    /\.json$/i.test(filename) || (!filename && /^(?:\{\s*"|\[\s*[\{"]|\[\s*\]|\{\s*\})/.test(text))
  return json ? parseJSON(text) : parseText(text)
}
