import { safeSources } from '../core/search.ts'
import type { Source } from '../core/types.ts'
import { request } from './openrouter.ts'

export async function lookup(query: string, signal?: AbortSignal): Promise<Source[]> {
  const response = await request('search', { query }, signal)
  const data = await response.json().catch(() => null)
  return safeSources(data?.results)
}
