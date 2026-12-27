import type { Attachment, Session, Turn } from './types.ts'

export type Saved = { session: Session; item: Attachment; time?: number; by?: string }
/** Everything uploaded to these sessions, the newest first. A copy counts as the file it came from. */
export function savedFiles(sessions: Session[]) {
  const files = new Map<string, Saved[]>()
  for (const session of sessions) {
    const seen = new Set<string>()
    const add = (item: Attachment, turn?: Turn) => {
      // Editing a message repeats its files under the same ID.
      if (item.kind === 'deleted' || item.kind === 'chat' || seen.has(item.id)) return
      seen.add(item.id)
      const key = 'text' in item ? item.name + '\n' + item.text : item.from || item.id
      files.set(key, [...(files.get(key) || []), { session, item, time: turn?.time, by: turn?.byId }])
    }
    for (const turn of [...session.messages].reverse()) turn.attachments?.forEach((a) => add(a, turn))
    session.context.files?.forEach((a) => add(a))
    // Pictures placed in a synthesis, or used as its cover.
    for (const id of Object.keys(session.images || {}))
      if (!session.attachments?.some((a) => a.id === id))
        add({ kind: 'image', id, name: session.title + ' · Image' })
  }
  const latest = (copies: Saved[]) => Math.max(...copies.map((f) => f.time ?? f.session.updated))
  return [...files.values()].sort((a, b) => latest(b) - latest(a))
}
/** The owner of a session can delete any file in it. Anyone else, only the files they sent. */
export const canDelete = (file: Saved, user: string) => !file.session.guest || file.by === user

export const deletedFile = (id: string): Attachment => ({ kind: 'deleted', id, name: 'File deleted' })
/** The same turn with the file's name and contents gone. */
export function withoutFile<T extends { attachments?: Attachment[] }>(turn: T, id: string): T {
  if (!turn.attachments?.some((a) => a.id === id)) return turn
  return { ...turn, attachments: turn.attachments.map((a) => (a.id === id ? deletedFile(id) : a)) }
}
/** The same record with every picture link to the file removed from its text, and the cover too. */
export function withoutPicture<T>(value: T, id: string): T {
  const link = new RegExp('!\\[[^\\]\\n]*\\]\\(images/' + id + '\\)', 'g')
  return JSON.parse(
    JSON.stringify(value, (key, v) =>
      (key === 'cover' || key === 'draftCover') && v === id
        ? false
        : typeof v === 'string'
          ? v.replace(link, '')
          : v,
    ),
  )
}
type Details = Pick<Session, 'attachments' | 'images' | 'summary' | 'gone'> & {
  context?: Partial<Session['context']>
}
/** The session's own record without the file. `gone` tells tabs that are already open. */
export function forgetFile<T extends Partial<Details>>(session: T, id: string): T {
  const next = withoutPicture(session, id)
  if (next.context?.files) next.context.files = next.context.files.filter((a) => a.id !== id)
  if (next.attachments) next.attachments = next.attachments.filter((a) => a.id !== id)
  if (next.images) delete next.images[id]
  delete next.summary
  next.gone = [...(next.gone || []).filter((old) => old !== id), id].slice(-200)
  return next
}
