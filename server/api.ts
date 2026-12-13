import { maxAttachments } from '../core/attachments.ts'
import { sql } from 'drizzle-orm'
import { imageKey, imageMime } from '../core/images.ts'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { patchSchema, readWorkspace, writeRecord, type Database } from './database.ts'
import { start, finish, loadKey, unlink } from './oauth.ts'
import { BUDGET } from '../core/prompt.ts'
import { model, modelList, record, relay, usage } from './bedrock.ts'
import { builtin as included } from '../core/types.ts'
// Replies on the included account run on this deployment's Bedrock access within a daily allowance.
const builtin = included.id
export type Runtime = { db: Database; owner: string; secret: string; display: string; hosted?: boolean }
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
export const api = new Hono<{ Bindings: Runtime }>().basePath('/api')
api.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  c.header('Referrer-Policy', 'no-referrer')
  if (!c.env.owner) {
    c.header('X-Tandem-Session', 'ended')
    return c.json({ error: 'Please sign in to Tandem.' }, 401)
  }
  if (
    c.req.method !== 'GET' &&
    (c.req.header('X-Tandem') !== '1' ||
      c.req.header('Sec-Fetch-Site') === 'cross-site' ||
      (c.req.header('origin') && new URL(c.req.url).origin !== c.req.header('origin')))
  )
    return c.json({ error: 'Invalid origin.' }, 403)
  await next()
})
api.use('*', bodyLimit({ maxSize: 8 * 1024 * 1024 }))
api.onError((e, c) => c.json({ error: 'The request could not be completed. Please retry.' }, 500))
api.get('/workspace', async (c) =>
  c.json({
    display: c.env.display,
    hosted: !!c.env.hosted,
    records: await readWorkspace(c.env.db, c.env.owner),
  }),
)
api.get('/usage', async (c) => {
  const { used, limit } = await usage(c.env.db, c.env.owner)
  return c.json({ used, limit })
})
api.get('/images/:session/:id', async (c) => {
  const { session, id } = c.req.param()
  if (!identifier.safeParse(session).success || !imageKey.test(id)) return c.notFound()
  const [[row]] = await c.env.db.atomic([
    sql`select data from tandem.draft_images where owner=${c.env.owner} and session=${session} and id=${id}`,
  ])
  const data = String(row?.data || '')
  const mime = imageMime(data)
  if (!mime) return c.notFound()
  c.header('Content-Type', mime)
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Cross-Origin-Resource-Policy', 'same-origin')
  return c.body(Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (char) => char.charCodeAt(0)))
})
api.put('/records/:id', async (c) => {
  const patch = patchSchema.safeParse(await c.req.json())
  const id = identifier.safeParse(c.req.param('id'))
  if (!patch.success || !id.success) return c.json({ error: 'Unsupported workspace record.' }, 400)
  const revision = await writeRecord(c.env.db, c.env.owner, id.data, patch.data)
  return revision
    ? c.json({ revision })
    : c.json({ error: 'Edited in another tab. Download your copy before reloading.' }, 409)
})
api.post('/oauth/start', async (c) => {
  const id = identifier.safeParse((await c.req.json()).id)
  if (!id.success || id.data === builtin || !c.env.secret)
    return c.json({ error: 'Sign-in unavailable.' }, 503)
  return c.json({ url: await start(c.env.db, c.env.owner, id.data, new URL(c.req.url).origin) })
})
api.get('/oauth/callback', async (c) => {
  const { code, state } = c.req.query()
  try {
    if (!state || !code) throw Error()
    const id = await finish(c.env.db, c.env.owner, c.env.secret, code, state)
    return c.redirect('/connected.html#' + encodeURIComponent(id), 303)
  } catch {
    return c.redirect('/connected.html#failed', 303)
  }
})
api.delete('/accounts/:id', async (c) => {
  await unlink(c.env.db, c.env.owner, c.req.param('id'))
  return c.json({ disconnected: true })
})
const completion = z.object({
  accountId: identifier,
  model: z.string().min(3).max(256),
  prompt: z.string().min(1).max(BUDGET),
  images: z
    .array(z.string().refine((value) => !!imageMime(value)))
    .max(maxAttachments)
    .optional(),
})
for (const kind of ['reply', 'synthesis', 'models']) {
  api.post('/' + kind, async (c) => {
    const models = kind === 'models'
    const input = await c.req.json()
    const request = completion.safeParse(input)
    if (!identifier.safeParse(input.accountId).success || (!models && !request.success))
      return c.json({ error: 'Invalid model or prompt size.' }, 400)
    const { db, owner, secret } = c.env
    if (input.accountId === builtin) {
      if (models) return c.json({ data: modelList() })
      const languageModel = model(input.model)
      if (!languageModel) return c.json({ error: 'This model is no longer included.' }, 400)
      if ((await usage(db, owner)).remaining <= 0)
        return c.json(
          { error: 'You’ve used today’s included model allowance. It resets at midnight UTC.' },
          429,
        )
      return new Response(
        relay(
          languageModel,
          request.data!.prompt,
          request.data!.images,
          kind === 'reply' ? 3000 : 8000,
          AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(120000)]),
          (tokens) => record(db, owner, tokens),
        ),
        {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        },
      )
    }
    const key = await loadKey(db, owner, input.accountId, secret)
    if (!key) return c.json({ error: 'Sign in to OpenRouter.' }, 401)
    let result
    try {
      result = await fetch(
        'https://openrouter.ai/api/v1/' + (models ? 'models/user' : 'chat/completions'),
        {
          method: models ? 'GET' : 'POST',
          redirect: 'error',
          headers: { Authorization: 'Bearer ' + key.value, 'Content-Type': 'application/json' },
          signal: AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(models ? 20000 : 120000)]),
          body: models
            ? undefined
            : JSON.stringify({
                model: input.model,
                max_tokens: kind === 'reply' ? 1500 : 4000,
                stream: true,
                messages: [
                  {
                    role: 'user',
                    content: request.data?.images?.length
                      ? [
                          { type: 'text', text: request.data.prompt },
                          ...request.data.images.map((url) => ({
                            type: 'image_url',
                            image_url: { url },
                          })),
                        ]
                      : input.prompt,
                  },
                ],
              }),
        },
      )
    } catch {
      return c.json({ error: 'OpenRouter is unreachable or timed out.' }, 502)
    }
    if (result.status === 401) await unlink(db, owner, input.accountId, key.sealed)
    if (!result.ok || !result.body) {
      const message: Record<number, string> = {
        401: 'Sign in to OpenRouter again.',
        402: 'Check your OpenRouter balance and key limit.',
        403: 'Access denied for this model.',
        429: 'Rate limited. Try again later.',
      }
      return c.json(
        { error: message[result.status] || 'OpenRouter could not complete this request.' },
        result.status === 401 ? 401 : 502,
      )
    }
    return new Response(result.body, {
      headers: {
        'Content-Type': models ? 'application/json' : 'text/event-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  })
}
