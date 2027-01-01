import { readCapped } from './drive.ts'
import type { Shapes } from '../core/types.ts'

// Pictures from OpenRouter's image models, on the person's own account (ADR-0063).
const base = 'https://openrouter.ai/api/v1/'
/** Larger than any picture a model makes at the sizes asked for. */
const largest = 30_000_000
/** Where a job runs, and its ID. OpenRouter also has regional servers, and only the one that took a job knows it. */
export const jobId = /^(?:[a-z0-9-]{1,30}\.)?openrouter\.ai\/gen-img-[\w-]{1,80}$/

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
  if (/data policy|privacy|guardrail/i.test(said))
    return new PictureError('Your OpenRouter privacy settings don’t allow this model.')
  if (/moderat|safety|polic|flagged|prohibit|sensitive|violat|nsfw/i.test(said))
    return new PictureError('The model refused this under its own rules. Ask for it in another way.')
  if (status === 403) return new PictureError('Access denied for this model.')
  if (status === 404) return new PictureError('OpenRouter no longer offers this model.')
  if (status === 429) return new PictureError('Rate limited. Try again later.')
  return new PictureError('The model couldn’t make this picture.')
}
const telling =
  /\b(?:aspect_ratio|response_format|input_references|stored|urls?|retention|zdr|privacy|guardrails?|policy|providers?|endpoints?|models?|parameters?|invalid|unsupported|enabled|required|resolution|size|quota|tier|billing|timed? ?out|overloaded|moderation|safety)\b/gi
/** Logs which step failed and why. What OpenRouter wrote can repeat the prompt, so only known words of it are kept. */
function failed(step: string, status: number | string, said = '') {
  const words = [...new Set(said.toLowerCase().match(telling))].join(' ')
  console.error('Tandem picture failed:', step, status, words)
  return refused(Number(status) || 502, said)
}
const ask = (url: string, key: string, signal: AbortSignal, body?: object) =>
  fetch(url, {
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
  const started = await ask(base + 'images/jobs', key, signal, body)
  if (started.ok) {
    const { id, polling_url: link } = await started.json()
    const job = (URL.canParse(link) ? new URL(link).host : 'openrouter.ai') + '/' + id
    if (!jobId.test(job)) throw failed('job address', 502)
    return { job }
  }
  const said = await started.text()
  const no = failed('start', started.status, said)
  // Jobs need stored links, which zero data retention and some accounts turn off. Only a refusal that
  // has nothing to do with jobs is final.
  if ([401, 402, 403, 429].includes(started.status)) throw no
  const made = await ask(base + 'images', key, signal, body)
  if (!made.ok) throw failed('at once', made.status, await made.text())
  const { data, usage } = JSON.parse(
    new TextDecoder().decode(await readCapped(made, largest * 1.4, 'This picture is too large.')),
  )
  return { ...checked(Buffer.from(String(data?.[0]?.b64_json || ''), 'base64')), tokens: tokensOf(usage) }
}
const tokensOf = (usage?: { total_tokens?: unknown }) => Number(usage?.total_tokens) || 0
// The first bytes say what a file is. Storage can send any picture as plain binary data.
const kinds: [RegExp, string][] = [
  [/^\x89PNG/, 'image/png'],
  [/^\xff\xd8\xff/, 'image/jpeg'],
  [/^RIFF[^]{4}WEBP/, 'image/webp'],
  [/^GIF8/, 'image/gif'],
  [/^(?:\xef\xbb\xbf)?\s*(?:<\?xml[^]*?)?(?:<!--[^]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i, 'image/svg+xml'],
]
function checked(picture: Uint8Array<ArrayBuffer>) {
  const start = Buffer.from(picture.subarray(0, 2000)).toString('latin1')
  const type = kinds.find(([looks]) => looks.test(start))?.[1]
  if (!type) throw failed('file type', picture.length + ' bytes')
  return { picture, type }
}
// Only where OpenRouter keeps finished pictures. The link comes from its answer, but is still checked.
const kept = (link: unknown) => {
  const url = URL.canParse(String(link)) ? new URL(String(link)) : null
  const ours =
    url?.protocol === 'https:' &&
    ((url.host === 'storage.googleapis.com' && url.pathname.startsWith('/openrouter-')) ||
      /^openrouter-[a-z0-9-]+\.storage\.googleapis\.com$/.test(url.host) ||
      /^([a-z0-9-]+\.)*openrouter\.ai$/.test(url.host))
  if (!ours) throw failed('file address', url?.host || 'none')
  return url
}
// OpenRouter's own link can pass the download on to its storage, so a redirect from there may go to any
// public HTTPS site. Never to an IP address or another port. No key: the link itself opens the picture.
async function download(link: unknown, signal: AbortSignal) {
  let url = kept(link)
  for (let hop = 0; hop < 4; hop++) {
    const file = await fetch(url, { redirect: 'manual', signal }).catch((error) =>
      String(error?.cause?.code || error?.name),
    )
    if (typeof file !== 'string' && file.ok) return file
    const to = typeof file !== 'string' && file.status < 400 && file.headers.get('location')
    if (!to || !URL.canParse(to, url)) {
      failed('download from ' + url.host, typeof file === 'string' ? file : file.status)
      throw new PictureError('OpenRouter is unreachable or timed out.', 503)
    }
    url = new URL(to, url)
    if (url.protocol !== 'https:' || url.port || !/\.[a-z][a-z0-9-]*$/.test(url.hostname))
      throw failed('redirect to ' + url.host, 502)
  }
  throw failed('redirects', 502)
}
/** The finished picture, or nothing while the job still runs. */
export async function collect(key: string, job: string, signal: AbortSignal) {
  const [host, id] = job.split('/')
  const answer = await ask('https://' + host + '/api/v1/images/jobs/' + id, key, signal)
  if (!answer.ok) {
    const no = failed('check', answer.status, await answer.text())
    throw answer.status === 429 || answer.status >= 500
      ? new PictureError('OpenRouter is unreachable or timed out.', 503)
      : no
  }
  const { status, error, urls, usage } = await answer.json()
  if (status === 'failed') throw failed('job', 'failed', String(error || ''))
  if (status !== 'completed') return
  const picture = await readCapped(await download(urls?.[0], signal), largest, 'This picture is too large.')
  return { ...checked(picture), tokens: tokensOf(usage) }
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
