import { BedrockAgentCoreClient, InvokeWebSearchCommand } from '@aws-sdk/client-bedrock-agentcore'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import type { Source } from '../core/types.ts'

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
