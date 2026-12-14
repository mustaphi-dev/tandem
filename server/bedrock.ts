import { streamText, type LanguageModel, type ModelMessage } from 'ai'
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { sql } from 'drizzle-orm'
import type { Database } from './database.ts'
import { imageMime } from '../core/images.ts'
type Entry = { id: string; bedrock: string; name: string; vision?: boolean }
// IDs follow OpenRouter's provider/model form so the client groups them by family.
export const catalogue: Entry[] = [
  { id: 'openai/gpt-oss-120b', bedrock: 'openai.gpt-oss-120b-1:0', name: 'GPT-OSS 120B' },
  { id: 'deepseek/deepseek-v3.2', bedrock: 'deepseek.v3.2', name: 'DeepSeek V3.2' },
  {
    id: 'mistralai/mistral-large-3',
    bedrock: 'mistral.mistral-large-3-675b-instruct',
    name: 'Mistral Large 3',
  },
  {
    id: 'mistralai/pixtral-large',
    bedrock: 'us.mistral.pixtral-large-2502-v1:0',
    name: 'Pixtral Large',
    vision: true,
  },
  { id: 'amazon/nova-2-lite', bedrock: 'us.amazon.nova-2-lite-v1:0', name: 'Nova 2 Lite', vision: true },
  { id: 'amazon/nova-pro', bedrock: 'us.amazon.nova-pro-v1:0', name: 'Nova Pro', vision: true },
  { id: 'qwen/qwen3-next-80b', bedrock: 'qwen.qwen3-next-80b-a3b', name: 'Qwen3 Next 80B' },
  { id: 'qwen/qwen3-vl-235b', bedrock: 'qwen.qwen3-vl-235b-a22b', name: 'Qwen3 VL 235B', vision: true },
  { id: 'moonshotai/kimi-k3.1', bedrock: 'us.moonshotai.kimi-k3.1', name: 'Kimi K3.1' },
  { id: 'minimax/minimax-m2.5', bedrock: 'minimax.minimax-m2.5', name: 'MiniMax M2.5' },
  // Bedrock grants these per account. Add them to TANDEM_MODELS once they are enabled.
  {
    id: 'anthropic/claude-sonnet-5.5',
    bedrock: 'us.anthropic.claude-sonnet-5-5',
    name: 'Claude Sonnet 5.5',
    vision: true,
  },
  { id: 'openai/gpt-5.5', bedrock: 'us.openai.gpt-5.5', name: 'GPT-5.5', vision: true },
  { id: 'x-ai/grok-4.7', bedrock: 'us.xai.grok-4.7', name: 'Grok 4.7', vision: true },
]
const verified = catalogue.slice(0, 10).map((m) => m.id)
export function enabledModels(list = process.env.TANDEM_MODELS) {
  const ids = list ? list.split(',').map((id) => id.trim()) : verified
  return catalogue.filter((m) => ids.includes(m.id))
}
// The shape of OpenRouter's /models/user, which the client already reads.
export const modelList = () =>
  enabledModels().map((m) => ({
    id: m.id,
    name: m.name,
    pricing: { prompt: '0', completion: '0' },
    architecture: {
      input_modalities: m.vision ? ['text', 'image'] : ['text'],
      output_modalities: ['text'],
    },
  }))
const limit = (name: string, fallback: number) => Number(process.env[name]) || fallback
export const allowance = () => ({
  user: limit('TANDEM_DAILY_TOKENS', 300_000),
  everyone: limit('TANDEM_GLOBAL_DAILY_TOKENS', 6_000_000),
})
export async function usage(db: Database, owner: string) {
  const [[mine], [all]] = await db.atomic([
    sql`select coalesce(sum(tokens),0)::bigint as used from tandem.usage where owner=${owner} and day=current_date`,
    sql`select coalesce(sum(tokens),0)::bigint as used from tandem.usage where day=current_date`,
  ])
  const { user, everyone } = allowance()
  const used = Number(mine.used)
  return { used, limit: user, remaining: Math.min(user - used, everyone - Number(all.used)) }
}
// One shared total for every included model. The table has no per-model column.
export async function usageHistory(db: Database, owner: string) {
  const [rows] = await db.atomic([
    sql`select to_char(d::date, 'YYYY-MM-DD') as day, coalesce(u.tokens, 0)::int as tokens
        from generate_series(current_date - 29, current_date, interval '1 day') as d
        left join tandem.usage u on u.owner=${owner} and u.day = d::date
        order by d`,
  ])
  return (rows as { day: string; tokens: number }[]).map((row) => ({
    day: String(row.day).slice(0, 10),
    tokens: Number(row.tokens),
  }))
}
export async function record(db: Database, owner: string, tokens: number) {
  await db.atomic([
    sql`insert into tandem.usage(owner,day,tokens) values (${owner},current_date,${Math.ceil(tokens)}) on conflict (owner,day) do update set tokens=tandem.usage.tokens+excluded.tokens`,
  ])
}
let provider: ReturnType<typeof createAmazonBedrock> | undefined
export const model = (id: string): LanguageModel | undefined => {
  const entry = enabledModels().find((m) => m.id === id)
  if (!entry) return
  provider ??= createAmazonBedrock({
    // The catalogue uses US inference-profile ids, which only resolve in a US Region.
    region: 'us-east-1',
    credentialProvider: fromNodeProviderChain(),
  })
  return provider(entry.bedrock)
}
const encoder = new TextEncoder()
const event = (data: unknown) => encoder.encode('data: ' + JSON.stringify(data) + '\n\n')
// Streams the reply as OpenAI-style server-sent events so the client parser is shared.
export function relay(
  languageModel: LanguageModel,
  prompt: string,
  images: string[] | undefined,
  maxOutputTokens: number,
  signal: AbortSignal,
  onUsage: (tokens: number) => Promise<void>,
) {
  const messages: ModelMessage[] = [
    {
      role: 'user',
      content: images?.length
        ? [
            { type: 'text', text: prompt },
            ...images.map((url) => ({
              type: 'file' as const,
              data: url.slice(url.indexOf(',') + 1),
              mediaType: imageMime(url) || 'image/png',
            })),
          ]
        : prompt,
    },
  ]
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = ''
      try {
        const result = streamText({
          model: languageModel,
          messages,
          maxOutputTokens,
          abortSignal: signal,
        })
        for await (const delta of result.textStream) {
          text += delta
          controller.enqueue(event({ choices: [{ delta: { content: delta } }] }))
        }
        const [usage, reason] = await Promise.all([result.usage, result.finishReason])
        await onUsage(usage.totalTokens || (prompt.length + text.length) / 4)
        controller.enqueue(event({ choices: [{ delta: {}, finish_reason: reason }] }))
        controller.enqueue(encoder.encode('data: [DONE]\n\n'))
      } catch {
        if (!signal.aborted) {
          await onUsage((prompt.length + text.length) / 4).catch(() => {})
          controller.enqueue(event({ error: { message: 'The model stopped unexpectedly.' } }))
        }
      } finally {
        controller.close()
      }
    },
  })
}
