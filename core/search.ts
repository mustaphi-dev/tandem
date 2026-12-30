import type { Source } from './types.ts'

export function sourcesText(sources: Source[]) {
  return sources.map((item, index) => `${index + 1}. ${item.title}\n${item.url}\n${item.snippet}`).join('\n\n')
}

// Only https links without a username or password, with a title. A bad result cannot add a script link.
export function safeSources(value: unknown): Source[] {
  if (!Array.isArray(value)) return []
  const sources: Source[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const record = item as Partial<Source>
    const title = String(record.title || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180)
    const snippet = String(record.snippet || '')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 280)
    let url: URL
    try {
      url = new URL(String(record.url || ''))
    } catch {
      continue
    }
    if (url.protocol !== 'https:' || url.username || url.password || !title) continue
    sources.push({ title, url: url.href, snippet })
    if (sources.length === 10) break
  }
  return sources
}
