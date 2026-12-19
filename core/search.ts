import type { Source } from './types.ts'

// A request for sources, not every sentence that happens to contain "search".
export function wantsSources(text: string) {
  return /\b(sources?|citations?|cite|look up|with links|search online|search the web)\b/i.test(text)
}

// Question phrasing and filler. Wikipedia matches these in article bodies, which is how
// "what are the most trending ADEs out there" found "Dating" and "Jersey City".
const stopWords = new Set(
  `a about an and any are as at be been can could did do does for from give had has have how i if in into is
  it its me most my of on or our out please should show some tell than that the their them there these they
  this those to was we were what when where which who why will with would you your s t`.split(/\s+/),
)

// Unicode letters, marks and digits, lower case. Marks keep scripts such as Hindi in one word.
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []

export function searchQuery(text: string) {
  const query = text.replace(/@[A-Za-z0-9._-]+/g, ' ').replace(/(^|\s)\/[A-Za-z]+\b/g, ' ')
  return words(query)
    .filter((word) => !stopWords.has(word))
    .slice(0, 12)
    .join(' ')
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

export function wikiResults(data: unknown, query: string) {
  const search = (data as { query?: { search?: { title?: string; snippet?: string }[] } })?.query?.search
  if (!Array.isArray(search)) return []
  // ponytail: keyword overlap on the title, not ranking. It drops pages that share no word with
  // the question, but keeps a weak match ("Ade" for "ADEs") and misses translations and synonyms
  // ("Tokyo Tower" for 東京タワー). Scripts written without spaces match only whole runs.
  // Replace with the search provider's own relevance score when Tandem moves off Wikipedia (#45).
  const singular = (word: string) => word.replace(/s$/, '')
  const keywords = new Set(words(searchQuery(query)).map(singular))
  const related = search.filter((item) => words(String(item?.title || '')).some((word) => keywords.has(singular(word))))
  return safeSources(
    related.map((item) => ({
      title: item?.title || '',
      url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(item?.title || '').replace(/ /g, '_')),
      snippet: item?.snippet || '',
    })),
  )
}
