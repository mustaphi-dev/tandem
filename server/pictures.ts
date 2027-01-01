import { readCapped } from './drive.ts'
import type { Shapes } from '../core/types.ts'

// Pictures from OpenRouter's image models, on the person's own account (ADR-0063).
const base = 'https://openrouter.ai/api/v1/'
/** Larger than any picture a model makes at the sizes asked for. */
const largest = 30_000_000
const types = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
export const jobId = /^gen-img-[\w-]{1,80}$/

export class PictureError extends Error {
  status: number
  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}
/** What went wrong, in words for the person. What OpenRouter wrote is only searched, never shown. */
function refused(status: number, said: string) {
  if (status === 401) return new PictureError('Sign in to OpenRouter again.', 401)
  if (status === 402 || /key.?limit|credit|balance/i.test(said))
    return new PictureError('Check your OpenRouter balance and key limit.')
  if (/moderat|safety|polic|flagged|prohibit|sensitive|violat|nsfw/i.test(said))
    return new PictureError('The model refused this under its own rules. Ask for it in another way.')
  if (status === 403) return new PictureError('Access denied for this model.')
  if (status === 404) return new PictureError('OpenRouter no longer offers this model.')
  if (status === 429) return new PictureError('Rate limited. Try again later.')
  return new PictureError('The model couldn’t make this picture. Try again.')
}
const ask = (path: string, key: string, signal: AbortSignal, body?: object) =>
  fetch(base + path, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    signal,
  }).catch(() => {
    throw new PictureError('OpenRouter is unreachable or timed out.', 503)
  })

export type Drawing = { model: string; prompt: string; shape?: string; references?: string[] }
/** Starts a job, or makes the picture at once for an account that cannot use jobs. */
export async function draw(key: string, { model, prompt, shape, references }: Drawing, signal: AbortSignal) {
  const body = {
    model,
    prompt,
    ...(shape && { aspect_ratio: shape }),
    ...(references?.length && {
      input_references: references.map((url) => ({ type: 'image_url', image_url: { url } })),
    }),
  }
  const started = await ask('images/jobs', key, signal, body)
  if (started.ok) {
    const { id } = await started.json()
    if (!jobId.test(String(id))) throw refused(502, '')
    return { job: String(id) }
  }
  const said = await started.text()
  // Jobs need stored links, which zero data retention and some accounts turn off.
  if (started.status !== 400) throw refused(started.status, said)
  const made = await ask('images', key, signal, body)
  if (!made.ok) throw refused(made.status, await made.text())
  const { data, usage } = JSON.parse(
    new TextDecoder().decode(await readCapped(made, largest * 1.4, 'This picture is too large.')),
  )
  const picture = Buffer.from(String(data?.[0]?.b64_json || ''), 'base64')
  return { ...checked(picture, data?.[0]?.media_type), tokens: tokensOf(usage) }
}
const tokensOf = (usage?: { total_tokens?: unknown }) => Number(usage?.total_tokens) || 0
function checked(picture: Uint8Array<ArrayBuffer>, type: unknown) {
  const mime = String(type || 'image/png')
    .split(';')[0]
    .trim()
  if (!picture.length || !types.includes(mime)) throw refused(502, '')
  return { picture, type: mime }
}
// Only where OpenRouter keeps finished pictures. The link comes from its answer, but is still checked.
const kept = (link: unknown) => {
  const url = URL.canParse(String(link)) ? new URL(String(link)) : null
  return url?.protocol === 'https:' &&
    url.host === 'storage.googleapis.com' &&
    url.pathname.startsWith('/openrouter-generated-media')
    ? url
    : null
}
/** The finished picture, or nothing while the job still runs. */
export async function collect(key: string, job: string, signal: AbortSignal) {
  const answer = await ask('images/jobs/' + job, key, signal)
  if (!answer.ok)
    throw answer.status === 429 || answer.status >= 500
      ? new PictureError('OpenRouter is unreachable or timed out.', 503)
      : refused(answer.status, await answer.text())
  const { status, error, urls, usage } = await answer.json()
  if (status === 'pending' || status === 'in_progress') return
  const url = status === 'completed' && kept(urls?.[0])
  if (!url) throw refused(502, String(error || ''))
  // No key: the link itself opens the picture.
  const file = await fetch(url, { redirect: 'error', signal }).catch(() => null)
  if (!file?.ok) throw new PictureError('OpenRouter is unreachable or timed out.', 503)
  const picture = await readCapped(file, largest, 'This picture is too large.')
  return { ...checked(picture, file.headers.get('content-type')), tokens: tokensOf(usage) }
}

type Listed = {
  id: string
  architecture?: { input_modalities?: string[] }
  supported_parameters?: { aspect_ratio?: { values?: string[] }; input_references?: { max?: number } }
}
/** Adds what each image model can draw to an account's models, and the models that only draw. */
export async function withPictures(models: { id: string }[], signal: AbortSignal) {
  // Public, and the list of models still works without it.
  const listed: Listed[] = await fetch(base + 'images/models', { redirect: 'error', signal })
    .then(async (r) => (r.ok ? (await r.json()).data : []))
    .catch(() => [])
  const drawing = new Map<string, Shapes>(
    listed.map((m) => [
      m.id,
      {
        shapes: (m.supported_parameters?.aspect_ratio?.values || []).filter((v) => v !== 'auto'),
        references: m.supported_parameters?.input_references?.max || 0,
      },
    ]),
  )
  const known = new Set(models.map((m) => m.id))
  return [
    ...models.map((m) => (drawing.has(m.id) ? { ...m, drawing: drawing.get(m.id) } : m)),
    ...listed.filter((m) => !known.has(m.id)).map((m) => ({ ...m, drawing: drawing.get(m.id) })),
  ]
}
