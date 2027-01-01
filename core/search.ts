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
      .replace(/<[^<>]+>/g, '')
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
// One entry for each page. A search returns the same page under two addresses or two titles, such as
// "What is MCP?" and "What is MCP? - Model Context Protocol".
export function distinctPages(sources: Omit<Source, 'snippet'>[]) {
  const seen = new Set<string>()
  return sources.flatMap((item) => {
    const { hostname, pathname, search } = new URL(item.url)
    const site = hostname.replace(/^www\./, '')
    const address = site + pathname.replace(/\/+$/, '') + search.replace(/[?&]utm_[^&]*/g, '')
    // Included models give the site's name as the title, which says nothing about the page.
    const named = /\s/.test(item.title)
    const keys = [address, ...(named ? [site + ' ' + item.title.replace(/\s[-–—|\\·]\s[^-–—|\\·]*$/, '')] : [])]
    const known = keys.some((key) => seen.has(key.toLowerCase()))
    for (const key of keys) seen.add(key.toLowerCase())
    return known ? [] : [{ ...item, title: named ? item.title : address, site }]
  })
}
