import { portable } from './images.ts'
import { liveModels } from './models.ts'
import { safeSources } from '../core/search.ts'
import { builtin, type SearchEvent, type Stream } from '../core/types.ts'
import { accessToken } from './account.ts'
let sessionEnded = () => {}
export const onSessionEnded = (handler: () => void) => (sessionEnded = handler)
export type Variant = ReturnType<typeof liveModels>[number]
const catalogues = new Map<string, Variant[]>()
export const connected = (id: string) => catalogues.has(id)
export const accountModels = (id: string) => catalogues.get(id) || []
/** "OpenRouter", then "OpenRouter 2" and so on, skipping names already in use. */
export function accountName(accounts: { name: string }[]) {
  const used = new Set(accounts.map((a) => a.name.toLowerCase()))
  let name = 'OpenRouter'
  for (let n = 2; used.has(name.toLowerCase()); n++) name = 'OpenRouter ' + n
  return name
}
export class RequestError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}
export async function request(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
  method = body ? 'POST' : 'GET',
) {
  const token = await accessToken()
  const response = await fetch('/api/' + path, {
    method,
    headers: {
      'X-Tandem': '1',
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal,
    cache: 'no-store',
  })
  if (response.status === 401 && response.headers.get('X-Tandem-Session') === 'ended') {
    sessionEnded()
    throw new RequestError('Your session ended. Sign in again.', 401)
  }
  if (response.status === 401 && body && typeof body === 'object' && 'accountId' in body)
    catalogues.delete(String(body.accountId))
  if (!response.ok)
    throw new RequestError(
      (await response.json().catch(() => null))?.error || 'Unable to reach Tandem. Retry shortly.',
      response.status,
    )
  return response
}
export async function refreshAccount(accountId: string, signal?: AbortSignal) {
  const { data } = await (await request('models', { accountId }, signal)).json()
  const models = liveModels(data)
  if (!models.length) throw Error('No text models available on this account.')
  catalogues.set(accountId, models)
}
export async function disconnect(id: string) {
  await request('accounts/' + encodeURIComponent(id), undefined, undefined, 'DELETE')
  catalogues.delete(id)
}
export async function connect(id: string, signal: AbortSignal) {
  const popup = window.open('about:blank', '_blank', 'popup,width=610,height=750')
  if (!popup) throw Error('Allow pop-ups to sign in.')
  popup.opener = null
  const channel = new BroadcastChannel('tandem-result')
  try {
    const { url } = await (await request('oauth/start', { id }, signal)).json()
    if (new URL(url).origin !== 'https://openrouter.ai') throw Error('Unexpected sign-in address.')
    signal.throwIfAborted()
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup()
        reject(Error('Sign-in expired.'))
      }, 300000)
      function cleanup() {
        clearTimeout(timeout)
        signal.removeEventListener('abort', cancel)
      }
      function cancel() {
        cleanup()
        reject(Error('Sign-in cancelled.'))
      }
      signal.addEventListener('abort', cancel, { once: true })
      channel.onmessage = ({ data }) => {
        if (data !== id && data !== 'failed') return
        cleanup()
        data === id ? resolve() : reject(Error('Could not sign in. Try again.'))
      }
      popup.location.replace(url)
    })
    await refreshAccount(id)
  } finally {
    channel.close()
    if (!popup.closed) popup.close()
  }
}
// Yields reply text. Search events go to onEvent, in stream order; other tandem events are ignored.
export async function* readStream(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  onEvent?: (event: SearchEvent) => void,
) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      buffer += value || ''
      const lines = buffer.split('\n')
      buffer = done ? '' : lines.pop() || ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (data === '[DONE]') return
        if (!data) continue
        const event = JSON.parse(data)
        const search = event.tandem?.search
        if (typeof search === 'string') onEvent?.({ search })
        if (Array.isArray(event.tandem?.sources))
          onEvent?.({ sources: safeSources(event.tandem.sources) })
        const choice = event.choices?.[0]
        if (event.error || choice?.error || choice?.finish_reason === 'error')
          throw Error('Model stream interrupted.')
        if (typeof choice?.delta?.content === 'string') yield choice.delta.content
        if (choice?.finish_reason === 'length') throw Error('Reply reached the output limit.')
      }
      if (done) throw Error('Connection closed before the response finished.')
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
export const supportsImages = (a: { accountId?: string; modelId?: string }) =>
  !!a.accountId && accountModels(a.accountId).some((m) => m.modelId === a.modelId && m.vision)

export const complete: Stream = async function* ({ agent, kind, prompt, signal, images, onEvent }) {
  if (!agent.accountId || !accountModels(agent.accountId).some((m) => m.modelId === agent.modelId))
    throw Error('Check this model in Integrations.')
  if (images?.length && !supportsImages(agent))
    throw Error('@' + agent.handle + ' does not support photos.')
  const data = images?.length ? await Promise.all(images.map((src) => portable(src))) : undefined
  const response = await request(
    kind,
    { accountId: agent.accountId, model: agent.modelId, prompt, images: data },
    signal,
  )
  if (!response.body) throw Error('No stream received.')
  // Only Tandem's own relay sends search events. Other accounts' streams pass through untouched (#80).
  yield* readStream(response.body, agent.accountId === builtin.id ? onEvent : undefined)
}
