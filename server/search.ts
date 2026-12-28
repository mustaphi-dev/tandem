import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import type { Source } from '../core/types.ts'

export type Found = { text: string; sources: Source[] }
const ask =
  'Search the web for the query below, then report what the pages say: the key facts, with their dates and numbers. ' +
  'Use only what the pages say, never your memory. If they disagree or do not answer it, say so. At most 250 words.\n\nQuery: '
let bedrock: BedrockRuntimeClient | undefined
// Amazon Nova's web grounding (ADR-0041). One attempt only: a skipped search costs less than a stalled reply.
export async function webSearch(
  query: string,
  signal: AbortSignal,
  client: Pick<BedrockRuntimeClient, 'send'> = (bedrock ??= new BedrockRuntimeClient({
    region: 'us-east-1',
    credentials: fromNodeProviderChain(),
    maxAttempts: 1,
  })),
): Promise<Found> {
  const { output } = await client.send(
    new ConverseCommand({
      modelId: 'us.amazon.nova-2-lite-v1:0',
      messages: [{ role: 'user', content: [{ text: ask + query.trim().slice(0, 200) }] }],
      toolConfig: { tools: [{ systemTool: { name: 'nova_grounding' } }] },
      inferenceConfig: { maxTokens: 900, temperature: 0 },
    }),
    { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) },
  )
  let text = ''
  const sources = new Map<string, Source>()
  for (const block of output?.message?.content || []) {
    text += block.text || ''
    for (const { location } of block.citationsContent?.citations || []) {
      const url = location?.web?.url
      if (url && sources.size < 5)
        sources.set(url, { title: location.web!.domain || url, url, snippet: '' })
    }
  }
  return { text: text.trim(), sources: [...sources.values()] }
}
