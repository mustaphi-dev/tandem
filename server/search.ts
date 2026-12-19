import { searchQuery, wikiResults } from '../core/search.ts'
import type { Source } from '../core/types.ts'

export async function searchWeb(query: string): Promise<Source[]> {
  const q = searchQuery(query)
  if (q.length < 2) return []
  const url =
    'https://en.wikipedia.org/w/api.php?action=query&list=search&utf8=&format=json&srlimit=4&srsearch=' +
    encodeURIComponent(q)
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Tandem/1.0 (https://github.com/mustaphi-dev/tandem) research',
    },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) return []
  return wikiResults(await response.json(), q)
}
