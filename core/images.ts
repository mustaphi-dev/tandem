import type { Session, Version } from './types.ts'

export const imageKey = /^[a-f0-9]{16}$/
export const imageLimit = 600_000
// Only accept our re-encoded raster files, never HTML, SVG or a remote URL.
export function imageMime(value: string) {
  if (value.length > imageLimit) return
  const parts = /^data:image\/(webp|png);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value)
  if (!parts || parts[2].length % 4) return
  const header = atob(parts[2].slice(0, 24))
  if (parts[1] === 'webp' && header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP')
    return 'image/webp'
  if (parts[1] === 'png' && header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
}
export function imageId(src: string) {
  return /^images\/([a-f0-9]{16})$/.exec(src)?.[1]
}
/** A picture as a synthesis holds it. */
export const imageLine = ({ id, name }: { id: string; name: string }) =>
  '![' + name.replace(/[[\]\\\s]+/g, ' ').trim() + '](images/' + id + ')'
type Layout = { align: 'left' | 'center' | 'right'; width?: number }
/** How a picture was placed in the editor, kept at the end of its name: "Dog {center 320}". Left needs no mark. */
export function readLayout(alt = ''): Layout & { name: string } {
  const [mark, align, width] = /\s*\{(left|center|right)(?: (\d{1,4}))?\}$/.exec(alt) || ['']
  return {
    name: alt.slice(0, alt.length - mark.length),
    align: (align as Layout['align']) || 'left',
    ...(Number(width) && { width: Number(width) }),
  }
}
export const withLayout = (name: string, { align, width }: Layout) =>
  align === 'left' && !width ? name : `${name} {${align}${width ? ' ' + Math.round(width) : ''}}`.trim()
/** For a file or another app, where the mark means nothing. */
export const withoutLayout = (markdown: string) =>
  markdown.replace(/!\[([^\]\n]*)\](?=\()/g, (_, alt) => '![' + readLayout(alt).name + ']')
/** Takes out pictures a model made up, and adds the ones it was asked for and left out. */
export function placeImages(text: string, lines: string[], before = '') {
  const known = before + lines.join()
  // One that was there stays as it was, with its place and size.
  const was = before.match(/!\[[^\]\n]*\]\(images\/[^)\s]*\)/g) || []
  const kept = text.replace(/!\[[^\]\n]*\]\((images\/[^)\s]*)\)/g, (line, at) =>
    known.includes('(' + at + ')') ? was.find((old) => old.endsWith('(' + at + ')')) || line : '',
  )
  return [kept.trim(), ...lines.filter((line) => !kept.includes(line.slice(line.lastIndexOf('(')))) ].join('\n\n')
}
export function imageSource(s: Session, id: string) {
  if (!imageKey.test(id)) return
  const data = s.images && Object.hasOwn(s.images, id) ? s.images[id] : undefined
  if (data) return imageMime(data) ? data : undefined
  // What someone else added to a shared session is known only from their message.
  const theirs = () =>
    s.messages.some((m) => m.attachments?.some((a) => a.id === id && (m.byId || (a.kind === 'image' && a.ai))))
  if (data === undefined && !theirs()) return
  const at = encodeURIComponent(s.id)
  return s.guest
    ? '/api/shared/' + encodeURIComponent(s.guest.owner) + '/' + at + '/images/' + id
    : '/api/images/' + at + '/' + id
}
export const savedCover = (s: Session, v = s.versions.at(-1)) => v?.cover ?? !!s.cover
export function coverSource(s: Session, cover: Version['cover']) {
  return cover === true ? '/assets/roam.webp' : cover ? imageSource(s, cover) : undefined
}

// Keep files referenced by any saved version, including versions before a restore.
// A draft retains all of its uploads until editing ends, so Undo can recover them.
export function pruneImages(s: Session) {
  if (!s.images || s.workingDraft !== undefined) return
  const used = new Set<string>()
  for (const turn of [s, ...s.messages])
    for (const item of turn.attachments || []) if (item.kind === 'image') used.add(item.id)
  for (const item of s.context.files || []) if (item.kind === 'image') used.add(item.id)
  for (const v of s.versions) {
    if (typeof v.cover === 'string') used.add(v.cover)
    for (const match of v.text.matchAll(/images\/([a-f0-9]{16})/g)) used.add(match[1])
  }
  for (const id of Object.keys(s.images)) if (!used.has(id)) delete s.images[id]
}
