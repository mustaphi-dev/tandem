import type { Provider } from '../core/providers.ts'
// Replies on a person's own key, straight from the company (ADR-0071). All four take the request OpenRouter
// takes, so one route serves them.
// ponytail: xAI calls this API deprecated, and Anthropic means its version for trying things out. Move one to
// its own API when it stops working here or a feature needs it.
type Service = {
  chat: string
  list: string
  headers: (key: string, listing: boolean) => Record<string, string>
  /** What comes before the model's own name in our IDs, as at OpenRouter. */
  slug: string
  /** The name of the answer's limit. */
  limit: 'max_tokens' | 'max_completion_tokens'
  models: (body: any) => { id: string; name: string; vision: boolean; context?: number }[]
}
const bearer = (key: string) => ({ Authorization: 'Bearer ' + key })
// The longest answer Tandem asks for. A model that writes less refuses the request.
const writesEnough = (most?: number) => !most || most >= 16000
const services: Record<Provider['id'], Service> = {
  openai: {
    chat: 'https://api.openai.com/v1/chat/completions',
    list: 'https://api.openai.com/v1/models',
    headers: bearer,
    slug: 'openai',
    limit: 'max_completion_tokens',
    // The list says nothing about what a model does, so that is read from its name.
    models: ({ data }) => {
      const ids: string[] = data.map((m: { id: string }) => m.id)
      return (
        ids
          .filter(
            (id) =>
              /^(gpt-(4o|4\.|[5-9]|\d\d)|o\d|chatgpt-)/.test(id) &&
              !/audio|realtime|transcribe|tts|image|search|research|codex|-pro\b/.test(id),
          )
          // A dated copy of a model that is there without its date.
          .filter((id) => !ids.some((other) => other !== id && id.replace(/-\d{4}-\d\d-\d\d$/, '') === other))
          .map((id) => ({
            id,
            name: id.replace(/^gpt/, 'GPT'),
            vision: !/^o\d-mini/.test(id) || id.startsWith('o4'),
          }))
      )
    },
  },
  anthropic: {
    chat: 'https://api.anthropic.com/v1/chat/completions',
    list: 'https://api.anthropic.com/v1/models?limit=1000',
    headers: (key) => ({ ...bearer(key), 'anthropic-version': '2026-10-21' }),
    slug: 'anthropic',
    limit: 'max_completion_tokens',
    models: ({ data }) =>
      data
        .filter((m: any) => writesEnough(m.max_tokens))
        .map((m: any) => ({
          id: m.id,
          name: m.display_name || m.id,
          vision: m.capabilities?.image_input?.supported !== false,
          context: m.max_input_tokens,
        })),
  },
  google: {
    chat: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    list: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    // Google's own list takes a bearer for a Google sign-in and refuses it, even beside a good key.
    headers: (key, listing) => (listing ? { 'x-goog-api-key': key } : bearer(key)),
    slug: 'google',
    limit: 'max_tokens',
    models: ({ models }) =>
      models
        .filter(
          (m: any) =>
            m.name.startsWith('models/gemini-') &&
            m.supportedGenerationMethods?.includes('generateContent') &&
            writesEnough(m.outputTokenLimit) &&
            !/image|tts|audio|live|embedding|robotics|computer-use/.test(m.name),
        )
        .map((m: any) => ({
          id: m.name.slice('models/'.length),
          name: m.displayName || m.name.slice('models/'.length),
          vision: true,
          context: m.inputTokenLimit,
        })),
  },
  xai: {
    chat: 'https://api.grok.com/v1/chat/completions',
    list: 'https://api.grok.com/v1/language-models',
    headers: bearer,
    slug: 'x-ai',
    limit: 'max_completion_tokens',
    models: ({ models }) =>
      models
        .filter((m: any) => !m.output_modalities || m.output_modalities.includes('text'))
        .map((m: any) => ({
          id: m.id,
          name: m.id.replace(/^grok/, 'Grok'),
          vision: !!m.input_modalities?.includes('image'),
          context: m.context_length,
        })),
  },
}
/** A failure whose message is ours, so the person can see it. */
export class ProviderError extends Error {
  status: 401 | 502
  constructor(message: string, status: 401 | 502 = 502) {
    super(message)
    this.status = status
  }
}
async function call(provider: Provider, key: string, url: string, signal: AbortSignal, body?: object) {
  const { name } = provider
  let response
  try {
    response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers: { ...services[provider.id].headers(key, !body), 'Content-Type': 'application/json' },
      signal,
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new ProviderError(name + ' is unreachable or timed out.')
  }
  if (response.ok && response.body) return response
  // Google and xAI refuse a wrong key with 400. What they wrote is only searched, never shown or logged.
  const said = response.status === 400 ? await response.text().catch(() => '') : ''
  if (response.status === 401 || /(valid|incorrect) api key|api key not valid/i.test(said))
    throw new ProviderError(name + ' didn’t accept this key. Check it and connect again.', 401)
  const message: Record<number, string> = {
    402: 'Check your ' + name + ' balance.',
    403: 'Your ' + name + ' key isn’t allowed to use this.',
    404: name + ' no longer offers this model.',
    429: name + ' says you’ve reached a limit. Check your balance, or try again later.',
  }
  throw new ProviderError(message[response.status] || name + ' could not complete this request.')
}
/** The models a key can use, in the shape of OpenRouter's list, which the client already reads. */
export async function providerModels(provider: Provider, key: string, signal: AbortSignal) {
  const { list, slug, models } = services[provider.id]
  const response = await call(provider, key, list, signal)
  try {
    return models(await response.json()).map(({ id, name, vision, context }) => ({
      id: slug + '/' + id,
      name,
      architecture: { input_modalities: vision ? ['text', 'image'] : ['text'], output_modalities: ['text'] },
      ...(context && { context_length: context }),
    }))
  } catch {
    throw new ProviderError(provider.name + ' could not complete this request.')
  }
}
export async function providerReply(
  provider: Provider,
  key: string,
  { model, messages, most }: { model: string; messages: object[]; most: number },
  signal: AbortSignal,
) {
  const { chat, slug, limit } = services[provider.id]
  const response = await call(provider, key, chat, signal, {
    model: model.startsWith(slug + '/') ? model.slice(slug.length + 1) : model,
    [limit]: most,
    stream: true,
    stream_options: { include_usage: true },
    messages,
  })
  return response.body!
}
