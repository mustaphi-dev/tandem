import type { Source } from './types.ts'

// A request for sources, not every sentence that happens to contain "search".
export function wantsSources(text: string) {
  return /\b(sources?|citations?|cite|look up|with links|search online|search the web)\b/i.test(text)
}

export function searchQuery(text: string) {
  const words = text
    .replace(/@[A-Za-z0-9._-]+/g, ' ')
    .replace(/(^|\s)\/[A-Za-z]+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 12)
  return words.join(' ')
}

export function sourcesText(sources: Source[]) {
  return sources.map((item, index) => `${index + 1}. ${item.title}\n${item.url}\n${item.snippet}`).join('\n\n')
}

// Only Wikipedia pages we asked for. A model, or a bad response, cannot add a link.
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
    if (url.protocol !== 'https:' || url.hostname !== 'en.wikipedia.org' || !url.pathname.startsWith('/wiki/'))
      continue
    if (!title) continue
    sources.push({ title, url: url.href, snippet })
    if (sources.length === 4) break
  }
  return sources
}

export function wikiResults(data: unknown) {
  const search = (data as { query?: { search?: { title?: string; snippet?: string }[] } })?.query?.search
  if (!Array.isArray(search)) return []
  return safeSources(
    search.map((item) => ({
      title: item?.title || '',
      url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(item?.title || '').replace(/ /g, '_')),
      snippet: item?.snippet || '',
    })),
  )
}
