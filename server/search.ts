import { BedrockAgentCoreClient, InvokeWebSearchCommand } from '@aws-sdk/client-bedrock-agentcore'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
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

let agentcore: BedrockAgentCoreClient | undefined
// AgentCore Web Search (ADR 0010). One attempt only: a skipped search costs less than a stalled reply.
export async function webSearch(
  query: string,
  signal: AbortSignal,
  client: Pick<BedrockAgentCoreClient, 'send'> = (agentcore ??= new BedrockAgentCoreClient({
    region: 'us-east-1',
    credentials: fromNodeProviderChain(),
    maxAttempts: 1,
  })),
): Promise<Source[]> {
  const { results } = await client.send(
    new InvokeWebSearchCommand({ webSearchId: 'web-search.v1', searchQuery: query.trim().slice(0, 200), maxResults: 5 }),
    { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) },
  )
  return (results || []).map((item) => ({ title: item.title || '', url: item.url || '', snippet: item.text || '' }))
}
