import type { Attachment, Session, Turn } from './types.ts'
import { imageSource } from './images.ts'

// What Bedrock takes in one request.
export const maxPhotos = 20
/** In characters, a book of about 400 pages. A longer file keeps its start. */
export const maxText = 1_000_000
// What waits to be sent is saved in one request, and the host refuses one over 6 MB (ADR-0065).
const maxTogether = 5_000_000
/** Why these can't go together, or nothing. */
export function tooMuch(items: Attachment[]) {
  if (items.filter((item) => item.kind === 'image').length > maxPhotos)
    return 'Models can look at ' + maxPhotos + ' photos at a time. Send the others in another message.'
  if (new Blob(items.map((item) => ('text' in item ? item.text : ''))).size > maxTogether)
    return 'These files are too big together. Send some of them in another message.'
}
export const maxImageBytes = 15 * 1024 * 1024
export const textTypes =
  '.txt,.md,.markdown,.csv,.tsv,.json,.log,.xml,.yaml,.yml,.js,.jsx,.ts,.tsx,.py,.go,.rs,.java,.rb,.php,.sh,.sql,.toml,.css,.html'
export const key = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16)

export function linkAttachment(value: string): Attachment {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw Error('Enter a full web address.')
  }
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.href.length > 2048
  )
    throw Error('Use an HTTP or HTTPS link without login details.')
  return { kind: 'link', name: url.hostname.replace(/^www\./, ''), id: key(), url: url.href }
}

// CSV and tab-separated values, including quotes, escaped quotes and CRLF.
// Keep the source table for the model. Chart only the first numeric series.
export function chartData(text: string) {
  const rows: string[][] = []
  const delimiter = text.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ','
  let cell = '',
    row: string[] = [],
    quoted = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (c === '"' && (quoted || !cell)) {
      if (quoted && text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (c === delimiter || c === '\n' || c === '\r')) {
      row.push(cell.trim())
      cell = ''
      if (c !== delimiter) {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else cell += c
  }
  const numeric = (v: string) => !!v && Number.isFinite(Number(v))
  if (quoted || !rows.length || rows.some((row) => !row[0] || row.length < 2))
    throw Error('Choose a CSV or TSV with labels and values in two columns.')
  const header = !numeric(rows[0][1]) ? rows.shift() : undefined
  if (!rows.length || rows.some((r) => !numeric(r[1])))
    throw Error('The second column must contain numbers.')
  if (rows.length > 1000) throw Error('Choose a chart with up to 1,000 rows.')
  return {
    label: header?.[1] || 'Value',
    points: rows.map((r) => ({ label: r[0], value: Number(r[1]) })),
  }
}

export function textAttachment(name: string, text: string): Attachment {
  // The name says so when only the start is kept, to the person and to the models.
  if (text.length > maxText) {
    name = 'Start of ' + name
    text = text.slice(0, maxText)
  }
  if (!text.trim() || text.includes('\0')) throw Error('Choose a non-empty UTF-8 text file.')
  // A useful preview is optional. Preserve arbitrary tabular data as a file.
  let chart = false
  if (/\.(csv|tsv)$/i.test(name)) {
    try {
      chartData(text)
      chart = true
    } catch {
      // Some tables have no numeric series, or too many rows to plot.
    }
  }
  return { id: key(), name: name.slice(0, 150), kind: chart ? 'chart' : 'file', text }
}

// A paste longer than this becomes a file. In a message it would crowd out the question.
const longPaste = 4000
/** What to do with text pasted into the message box. Null leaves it as plain text. */
export function pasteKind(text: string): 'file' | 'chat' | 'github' | 'drive' | null {
  if (text.length > longPaste) return 'file'
  const url = /^https:\/\/\S+$/i.test(text.trim()) ? URL.parse(text.trim()) : null
  if (!url) return null
  const { hostname, pathname } = url
  const host = hostname.replace(/^www\./, '')
  // Chat sites forbid automated reading, so their pages are never fetched.
  if (
    /^(chatgpt\.com|chat\.openai\.com|claude\.ai|gemini\.google\.com|g\.co|grok\.com|chat\.deepseek\.com|chat\.mistral\.ai|copilot\.microsoft\.com|kimi\.com|perplexity\.ai)$/.test(
      host,
    )
  )
    return host === 'g.co' && !pathname.startsWith('/gemini') ? null : 'chat'
  // Only links to a file. An issue or a folder stays a plain link.
  if (host === 'raw.githubusercontent.com') return 'github'
  if (host === 'github.com' && /^\/[^/]+\/[^/]+(\/?|\/(blob|raw)\/.+)$/.test(pathname)) return 'github'
  if (host === 'docs.google.com' && /^\/(document|spreadsheets)\//.test(pathname)) return 'drive'
  if (host === 'drive.google.com' && /^\/(file\/|open$|uc$)/.test(pathname)) return 'drive'
  return null
}

export async function readAttachment(file: File, encode: (f: File) => Promise<string>) {
  if (file.type.startsWith('image/')) {
    const data = await encode(file)
    const item: Attachment = { kind: 'image', id: key(), name: file.name.slice(0, 150) || 'Photo' }
    return { item, data }
  }
  if (!textTypes.split(',').some((ext) => file.name.toLowerCase().endsWith(ext)))
    throw Error('Choose a photo, PDF, Word (.docx), text, code or data file.')
  let text: string
  try {
    const start = await file.slice(0, maxText * 4).arrayBuffer()
    // The cut can fall inside a character, which is no reason to refuse the file.
    text = new TextDecoder('utf-8', { fatal: true }).decode(start, { stream: file.size > maxText * 4 })
  } catch {
    throw Error('This file must be UTF-8 text.')
  }
  return { item: textAttachment(file.name, text), data: undefined }
}

export function imageInputs(s: Session, turn?: Turn) {
  const images = []
  const seen = new Set<string>()
  for (const item of [...(turn?.attachments || []), ...(s.context.files || [])]) {
    if (item.kind !== 'image' || seen.has(item.id)) continue
    seen.add(item.id)
    images.push(item)
    if (images.length === maxPhotos) break
  }
  if (!images.length) return
  return images.map(({ id }) => {
    const source = imageSource(s, id)
    if (!source) throw Error('A photo is unavailable. Please attach it again.')
    return source
  })
}

/** Pictures that models made since the message before the latest one, for a model that can see them. */
export function picturesLately(s: Session) {
  const asked = s.messages.flatMap((m, i) => (m.author === 'You' ? i : [])).at(-2) ?? 0
  return s.messages
    .slice(asked)
    .flatMap((m) => m.attachments || [])
    .flatMap((item) => (item.kind === 'image' && item.ai && imageSource(s, item.id)) || [])
}

export function referenceText(item: Attachment) {
  if (item.kind === 'deleted') return '[File deleted]'
  if (item.kind === 'image') return '[Image: ' + item.name + ']'
  if (item.kind === 'link') return '[Link reference only] ' + item.url
  return '[' + (item.kind === 'chart' ? 'Chart data' : 'File') + ': ' + item.name + ']\n' + item.text
}

// Drafts and Markdown exports can use session images directly. Keep attached
// code and notes literal even if they contain a Markdown fence themselves.
export function turnMarkdown(turn: Turn) {
  const files = turn.attachments?.map((item) => {
    if (item.kind === 'deleted') return ''
    const label = item.name.replace(/[\[\]\\\r\n]/g, ' ')
    if (item.kind === 'image') return '![' + label + '](images/' + item.id + ')'
    if (item.kind === 'link') return '<' + item.url + '>'
    const fence = String.fromCharCode(96).repeat(
      Math.max(2, ...(item.text.match(/\x60+/g) || []).map((s) => s.length)) + 1,
    )
    return label + '\n\n' + fence + '\n' + item.text + '\n' + fence
  })
  return [turn.text, ...(files || [])].filter(Boolean).join('\n\n')
}
