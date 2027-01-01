import type { Session } from './types.ts'

// Code is matched first and left alone, as an address there is often an example to fill in. One that
// stands alone in code marks is a link that the model dressed up.
const pattern =
  /```[\s\S]*?(?:```|$)|\[((?:[^[\]\n]|\[[^\]\n]*\])*)\]\(\s*<?(https?:\/\/(?:www\.)?github\.com\/[^\s)>]+)>?[^)\n]*\)|`(https?:\/\/(?:www\.)?github\.com\/[^\s`]+)`|`[^`\n]+`|<?(https?:\/\/(?:www\.)?github\.com\/[^\s<>()[\]"'`|*]*[\w/-])>?/gi
/** Which of these addresses lead nowhere. */
export type FindMissing = (urls: string[]) => Promise<string[]>

const repository = (url: string) =>
  'github.com/' +
  new URL(url).pathname
    .split('/')
    .slice(1, 3)
    .join('/')
    .replace(/\.git$/, '')
    .toLowerCase()

/** Everything the person gave. A private repository looks missing from outside, so its links are kept. */
export const given = (s: Session) =>
  JSON.stringify([
    s.context,
    s.versions.at(-1)?.text,
    s.messages.filter((m) => m.author === 'You' || m.manual),
  ]).toLowerCase()

/** Models give GitHub links from memory, and many lead nowhere (#288). Those become plain text with a note. */
export async function markMissingLinks(text: string, session: Session, find?: FindMissing) {
  const urls = new Set<string>()
  for (const [, , linked, coded, bare] of text.matchAll(pattern)) {
    const url = linked || coded || bare
    if (url && URL.canParse(url)) urls.add(url)
  }
  if (!find || !urls.size) return text
  const known = given(session)
  const unsure = [...urls].filter((url) => !known.includes(repository(url)))
  if (!unsure.length) return text
  // A check that fails says nothing about the links, so they stay.
  const missing = new Set(await find(unsure).catch(() => []))
  return text.replace(pattern, (whole, label?: string, linked?: string, coded?: string, bare?: string) =>
    missing.has(linked || coded || bare || '')
      ? (label || linked || coded || bare)!.replace(/https?:\/\//gi, '') + ' (link not found)'
      : whole,
  )
}
