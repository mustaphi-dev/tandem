import { imageKey } from './images.ts'
import type { Attachment, Session, Turn, Version } from './types.ts'

/** `by` is everyone who sent it: any message can repeat a file's ID. */
export type Saved = { session: Session; item: Attachment; time?: number; by: (string | undefined)[] }
/** Everything uploaded to these sessions, the newest first. A copy counts as the file it came from. */
export function savedFiles(sessions: Session[]) {
  const files = new Map<string, Saved[]>()
  for (const session of sessions) {
    const seen = new Map<string, Saved>()
    const add = (item: Attachment, turn?: Turn) => {
      // Editing a message repeats its files under the same ID.
      if (item.kind === 'deleted' || item.kind === 'chat') return
      const known = seen.get(item.id)
      if (known) return void known.by.push(turn?.byId)
      const saved = { session, item, time: turn?.time, by: [turn?.byId] }
      seen.set(item.id, saved)
      const key = 'text' in item ? item.name + '\n' + item.text : item.from || item.id
      files.set(key, [...(files.get(key) || []), saved])
    }
    for (const turn of [...session.messages].reverse()) turn.attachments?.forEach((a) => add(a, turn))
    session.context.files?.forEach((a) => add(a))
    // Pictures placed in a synthesis, or used as its cover.
    for (const id of Object.keys(session.images || {}))
      if (!session.attachments?.some((a) => a.id === id))
        add({ kind: 'image', id, name: session.title + ' · Image' })
  }
  return [...files.values()].sort((a, b) => lastUsed(b) - lastUsed(a))
}
export const lastUsed = (copies: Saved[]) => Math.max(...copies.map((f) => f.time ?? f.session.updated))

/** The format a version was written in. Old versions may have no readable context. */
export function formatOf(version: Version): string {
  try {
    return JSON.parse(version.context).format || ''
  } catch {
    return ''
  }
}
export type Synthesis = { session: Session; version: Version; name: string; format: string; ai: boolean }
/** The latest saved synthesis of each session. */
export function savedSyntheses(sessions: Session[]): Synthesis[] {
  return sessions.flatMap((session) => {
    const version = session.versions.at(-1)
    if (!version) return []
    return {
      session,
      version,
      format: formatOf(version) || session.context.format,
      name: /^#\s+(.+)$/m.exec(version.text)?.[1].trim() || session.title,
      // Editing AI text by hand leaves it partly AI, so every version counts.
      ai: session.versions.some(
        (v) =>
          v.tag?.startsWith('Synthesis') ||
          (v.tag === 'Combined takeaways' &&
            session.messages.slice(0, v.at).some((m) => m.author !== 'You')),
      ),
    }
  })
}
/** The owner of a session can delete any file in it. Anyone else, only the files they sent. */
export const canDelete = (file: Saved, user: string) => !file.session.guest || file.by.includes(user)

export const deletedFile = (id: string): Attachment => ({ kind: 'deleted', id, name: 'File deleted' })
type Holder = { attachments?: Attachment[] }
/** Whether a message has the file. A stored message can hold anything a guest once sent. */
export const holds = ({ attachments }: Holder, id: string) =>
  Array.isArray(attachments) && attachments.some((a) => a?.id === id && a.kind !== 'deleted')
/** The same turn with the file's name and contents gone. */
export function withoutFile<T extends Holder>(turn: T, id: string): T {
  if (!holds(turn, id)) return turn
  return { ...turn, attachments: turn.attachments!.map((a) => (a?.id === id ? deletedFile(id) : a)) }
}
/**
 * Shared context as a synthesis keeps it: which files it had, without their text, which the session holds
 * (ADR-0067). Takes an older copy too, which can hold the text or be unreadable.
 */
export function contextCopy(context: Session['context'] | string): string {
  try {
    const from = typeof context === 'string' ? JSON.parse(context) : context
    return JSON.stringify(from, (key, value) => (key === 'text' ? undefined : value))
  } catch {
    return String(context)
  }
}
export const sameContext = (copy: string | undefined, context: Session['context']) =>
  contextCopy(copy || '') === contextCopy(context)
// Each synthesis keeps the Shared context it was written from as JSON text.
function withoutContextFile(text: string, id: string) {
  if (!text.includes(id)) return text
  try {
    const context = JSON.parse(text)
    if (!Array.isArray(context?.files)) return text
    return JSON.stringify({ ...context, files: context.files.filter((a: Attachment) => a?.id !== id) })
  } catch {
    // Old versions may have no readable context.
    return text
  }
}
/** The same record without the file's picture links, its use as a cover, and its copy in a saved context. */
export function withoutCopies<T>(value: T, id: string): T {
  // A name stops at the next ![, so that text full of them is read only once.
  const link = new RegExp('!\\[(?:(?!!\\[)[^\\]\\n])*\\]\\(images/' + id + '\\)', 'g')
  return JSON.parse(
    JSON.stringify(value, (key, v) =>
      (key === 'cover' || key === 'draftCover') && v === id
        ? false
        : typeof v === 'string'
          ? (key === 'context' ? withoutContextFile(v, id) : v).replace(link, '')
          : v,
    ),
  )
}
/** The deleted files, from a session's `gone` list, that something sent to it still names. */
export function goneFrom(value: unknown, gone: unknown): string[] {
  if (!Array.isArray(gone) || !gone.length) return []
  const text = JSON.stringify(value)
  return gone.filter((id) => typeof id === 'string' && imageKey.test(id) && text.includes(id))
}
type Details = Pick<Session, 'attachments' | 'images' | 'summary' | 'gone'> & {
  context?: Partial<Session['context']>
}
/** The session's own record without the file. `gone` tells tabs that are already open. */
export function forgetFile<T extends Partial<Details>>(session: T, id: string): T {
  const next = withoutCopies(session, id)
  if (next.context?.files) next.context.files = next.context.files.filter((a) => a.id !== id)
  if (next.attachments) next.attachments = next.attachments.filter((a) => a.id !== id)
  if (next.images) delete next.images[id]
  delete next.summary
  next.gone = [...(next.gone || []).filter((old) => old !== id), id].slice(-200)
  return next
}

type Numbered = Pick<Session, 'versions' | 'dropped'>
/** The number for a new version. A deleted version's number is never used again (ADR-0039). */
export const nextVersion = (s: Numbered) =>
  Math.max(0, s.versions.at(-1)?.number || 0, ...(s.dropped || [])) + 1
export const withoutVersions = (s: Numbered, numbers: number[]) => ({
  versions: s.versions.filter((v) => !numbers.includes(v.number)),
  dropped: [...new Set([...(s.dropped || []), ...numbers])],
})
