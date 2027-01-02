import { LinkError, readDrive } from './drive.ts'
import { missingOnGitHub, readGitHub } from './github.ts'
import { chartData, maxPhotos } from '../core/attachments.ts'
import { notionMaths } from '../core/maths.ts'
import { sql } from 'drizzle-orm'
import { imageKey, imageMime } from '../core/images.ts'
import { deleteFile, deleteVersion } from './files.ts'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { patchSchema, readWorkspace, wellFormedJson, writeRecord, type Database } from './database.ts'
import { start, finish, loadKey, saveKey, unlink, SignInError, usableSecret } from './oauth.ts'
import { providerModels, providerReply, ProviderError } from './providers.ts'
import {
  access,
  addImage,
  appendTurns,
  invite,
  inviteLink,
  join,
  leave,
  memberships,
  readShared,
  removeMember,
  saveDraft,
  setRole,
  stopSharing,
} from './sharing.ts'
import {
  disconnectTool,
  finishTool,
  openTool,
  ready,
  addToNotion,
  saveToNotion,
  startTool,
  toolIds,
  toolItems,
  toolStatus,
} from './tools.ts'
import { publish, published, unpublish } from './public.ts'
import {
  enterPin,
  holdsKey,
  isLocked,
  lockSession,
  lockState,
  ownsAccount,
  pinFormat,
  setPin,
  unlockSession,
} from './locks.ts'
import { BUDGET, mostRead } from '../core/prompt.ts'
import { accountHistory, countTokens, recordAccount } from './account-usage.ts'
import {
  estimate,
  model,
  modelList,
  relay,
  reserve,
  searchable,
  settle,
  usage,
  usageHistory,
} from './bedrock.ts'
import { collect, draw, jobId, PictureError, withPictures } from './pictures.ts'
import { webSearch } from './search.ts'
import { longestReply, steady } from './steady.ts'
import { unpack } from './unpack.ts'
import { isDeleted, markDeleted } from './tombstone.ts'
import { authAdmin, deleteAccount, purgeDeletionRecords } from './deletion.ts'
import { builtin as included, steps, tokensSpent } from '../core/types.ts'
import { providerOf } from '../core/providers.ts'
// Replies on the included account run on this deployment's Bedrock access within a one-time allowance.
const builtin = included.id
export type Runtime = {
  db: Database
  owner: string
  secret: string
  display: string
  hosted?: boolean
  // Replaced in tests, which have no sign-in service.
  ownsAccount?: typeof ownsAccount
  admin?: Parameters<typeof deleteAccount>[2]
}
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
// Collaborators' turns render in the owner's workspace, so they must have the shape the transcript expects.
// An optional field of the wrong kind is dropped, so it neither breaks a page nor holds back the rest.
const lenient = <T extends z.ZodType>(type: T) => type.optional().catch(undefined)
const isChart = (text: string) => {
  try {
    return !!chartData(text)
  } catch {
    return false
  }
}
const file = { id: z.string(), name: z.string() }
const sharedAttachment = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('image'),
    ...file,
    from: lenient(z.string()),
    ai: lenient(z.literal(true)),
  }),
  z.object({ kind: z.literal('deleted'), ...file }),
  z.object({ kind: z.literal('file'), ...file, text: z.string() }),
  // Without a table there is nothing to draw, so it is kept as a file.
  z
    .object({ kind: z.literal('chart'), ...file, text: z.string() })
    .transform((item) => (isChart(item.text) ? item : { ...item, kind: 'file' as const })),
  z.object({
    kind: z.literal('link'),
    ...file,
    url: z.url({ protocol: /^https?$/ }),
    from: lenient(z.string()),
  }),
])
// The range of a JavaScript date. The pages turn these into dates.
const latest = 8.64e15
const sharedTurns = z
  .array(
    z
      .object({
        id: z.string().max(80),
        author: z.string().max(80),
        text: z.string(),
        // Refusing an impossible one would hold back every message sent with it.
        time: z.number().transform((time) => (Math.abs(time) <= latest ? time : Date.now())),
        attachments: lenient(
          z.array(z.unknown()).transform((items) =>
            items.flatMap((item) => {
              const known = sharedAttachment.safeParse(item)
              return known.success ? [known.data] : []
            }),
          ),
        ),
        recipients: lenient(z.array(z.string())),
        mentioned: lenient(z.array(z.string())),
        filing: lenient(z.object({ kind: z.enum(['add', 'page', 'change']), title: z.string() })),
        section: lenient(z.literal([0, 1, 2])),
        request: lenient(z.string()),
        note: lenient(z.string()),
        takeaway: lenient(z.string()),
        safeguard: lenient(z.string()),
        error: lenient(z.string()),
        role: lenient(z.string()),
        family: lenient(z.string()),
        originalModel: lenient(z.string()),
        importId: lenient(z.string()),
        replyTo: lenient(z.string()),
        live: lenient(z.boolean()),
        simulated: lenient(z.boolean()),
        parallel: lenient(z.boolean()),
        synthesis: lenient(z.boolean()),
        hasOriginalTime: lenient(z.boolean()),
      })
      .passthrough(),
  )
  .max(100)
const versionFields = {
  number: z.number().int().positive(),
  tag: z.string().max(120),
  time: z.number().min(-latest).max(latest),
  at: lenient(z.number()),
  context: lenient(z.string()),
  cover: lenient(z.union([z.boolean(), z.string().regex(imageKey)])),
  disagreements: lenient(z.array(z.string())),
}
export const api = new Hono<{ Bindings: Runtime }>().basePath('/api')
// Amplify calls this process on an internal URL. The browser still sends the public origin
// and marks the fetch same-origin, which a page on another site cannot forge.
function rejectedOrigin(headers: Headers, method: string, url: string) {
  if (method === 'GET') return false
  const site = headers.get('Sec-Fetch-Site')
  if (headers.get('X-Tandem') !== '1' || site === 'cross-site') return true
  const origin = headers.get('origin')
  if (!origin || site === 'same-origin' || site === 'none') return false
  try {
    return new URL(url).origin !== origin
  } catch {
    return true
  }
}
export function sessionEnded() {
  return Response.json(
    { error: 'Please sign in to Tandem.' },
    {
      status: 401,
      headers: {
        'X-Tandem-Session': 'ended',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    },
  )
}
api.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  c.header('Referrer-Policy', 'no-referrer')
  if (!c.env.owner) return sessionEnded()
  // A deleted account's token stays valid until it expires; refuse it on every route but the deletion
  // itself, which must be able to run again after a failure and only ever deletes.
  const deleting = c.req.method === 'DELETE' && c.req.path === '/api/account'
  if (!deleting && await isDeleted(c.env.db, c.env.owner, Date.now())) return sessionEnded()
  if (rejectedOrigin(c.req.raw.headers, c.req.method, c.req.url))
    return c.json({ error: 'Invalid origin.' }, 403)
  await next()
})
api.use('*', async (c, next) => {
  c.req.raw = unpack(c.req.raw)
  await next()
})
const sessionFull =
  'This session is full, so this isn’t saved. Ask its owner to delete some files from it, or start a new session.'
const tooLarge = 'That’s more than 8 MB, so it can’t be saved. Remove a large file and try again.'
api.on(
  ['POST', 'PUT', 'DELETE'],
  '*',
  bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c) => c.json({ error: tooLarge }, 413) }),
)
api.onError((error, c) => {
  if (c.req.path === '/api/workspace') console.error('Tandem workspace read failed', error.name)
  return c.json({ error: 'The request could not be completed. Please retry.' }, 500)
})
api.get('/workspace', async (c) =>
  c.json({
    display: c.env.display,
    user: c.env.owner,
    hosted: !!c.env.hosted,
    records: await readWorkspace(c.env.db, c.env.owner),
    memberships: await memberships(c.env.db, c.env.owner),
    locked: await lockState(c.env.db, c.env.owner),
  }),
)
// ADR-0038. A locked session leaves the server only with a key, which only the right PIN gives.
const lockKey = (c: Context<{ Bindings: Runtime }>) => c.req.header('X-Tandem-Lock')
const sealed = async (c: Context<{ Bindings: Runtime }>, owner: string, id: string) =>
  owner === c.env.owner &&
  (await isLocked(c.env.db, owner, id)) &&
  !(await holdsKey(c.env.db, owner, lockKey(c)))
const lockedError = { error: 'This session is locked. Enter your PIN to open it.' }
const pinInput = z.object({
  pin: z.string().regex(pinFormat),
  email: z.string().max(320).optional(),
  password: z.string().max(1000).optional(),
})
api.post('/lock/pin', async (c) => {
  const input = pinInput.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'Choose a PIN of 4 digits.' }, 400)
  const { pin, email, password } = input.data
  let proved = await holdsKey(c.env.db, c.env.owner, lockKey(c))
  if (!proved && email && password) {
    const owns = await (c.env.ownsAccount || ownsAccount)(c.env.owner, email, password)
    if (owns === 'busy') return c.json({ error: 'Too many attempts. Wait a minute and try again.' }, 429)
    if (!owns) return c.json({ error: 'That password isn’t right.' }, 403)
    proved = true
  }
  const set = await setPin(c.env.db, c.env.owner, pin, proved)
  return set ? c.json(set) : c.json({ error: 'You already have a PIN.' }, 409)
})
api.post('/lock/open', async (c) => {
  const input = pinInput.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'Enter your 4-digit PIN.' }, 400)
  const result = await enterPin(c.env.db, c.env.owner, input.data.pin)
  if (result.key)
    return c.json({ key: result.key, records: await readWorkspace(c.env.db, c.env.owner, true) })
  if (result.error === 'held') {
    const minutes = Math.max(1, Math.ceil((result.until - Date.now()) / 60_000))
    return c.json(
      { error: `Too many tries. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.` },
      429,
    )
  }
  if (result.error === 'none') return c.json({ error: 'You don’t have a PIN yet.' }, 404)
  return c.json({ error: `Wrong PIN. ${result.left} ${result.left === 1 ? 'try' : 'tries'} left.` }, 403)
})
api.put('/lock/sessions/:id', async (c) => {
  const id = identifier.safeParse(c.req.param('id'))
  if (id.success && (await lockSession(c.env.db, c.env.owner, id.data))) return c.json({ locked: true })
  return c.json({ error: 'Turn off sharing and public links before you lock this session.' }, 409)
})
api.delete('/lock/sessions/:id', async (c) => {
  if (!(await holdsKey(c.env.db, c.env.owner, lockKey(c)))) return c.json(lockedError, 423)
  await unlockSession(c.env.db, c.env.owner, c.req.param('id'))
  return c.json({ locked: false })
})
api.use('/records/:id', async (c, next) =>
  (await sealed(c, c.env.owner, c.req.param('id'))) ? c.json(lockedError, 423) : next(),
)
for (const path of ['/shared/:owner/:id', '/shared/:owner/:id/*'])
  api.use(path, async (c, next) =>
    (await sealed(c, c.req.param('owner')!, c.req.param('id')!)) ? c.json(lockedError, 423) : next(),
  )
// Links to a locked session can't be made, even with the PIN.
api.use('/sessions/:id/*', async (c, next) =>
  c.req.method === 'POST' && (await isLocked(c.env.db, c.env.owner, c.req.param('id')!))
    ? c.json({ error: 'Remove the lock before you share this session.' }, 409)
    : next(),
)
api.get('/usage', async (c) => {
  const { used, limit } = await usage(c.env.db, c.env.owner)
  const [days, accounts] = await Promise.all([
    usageHistory(c.env.db, c.env.owner),
    accountHistory(c.env.db, c.env.owner),
  ])
  return c.json({ used, limit, scope: 'included', days, accounts })
})
type Call = Context<{ Bindings: Runtime }>
function sendFile(c: Call, file: { data: Uint8Array; name: string; mime: string }) {
  c.header('Content-Type', 'application/octet-stream')
  c.header('Content-Disposition', 'attachment')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-File-Name', encodeURIComponent(file.name))
  c.header('X-File-Type', file.mime)
  return c.body(file.data as Uint8Array<ArrayBuffer>)
}
// Linked accounts that bring files in (ADR-0045). Their tokens never leave the server.
const toolId = z.enum(toolIds)
const linkOf = (c: Call) => ({ ...c.env, signal: c.req.raw.signal })
async function withTool(c: Call, run: (tool: z.infer<typeof toolId>) => Promise<Response>) {
  const tool = toolId.safeParse(c.req.param('tool'))
  if (!tool.success) return c.notFound()
  if (!ready(tool.data, c.env.secret))
    return c.json({ error: 'Connecting isn’t set up on this site yet.' }, 503)
  try {
    return await run(tool.data)
  } catch (error) {
    if (error instanceof LinkError) return c.json({ error: error.message }, 400)
    console.error('Tandem tool failed', tool.data, error instanceof Error ? error.name : 'Error')
    return c.json({ error: 'That didn’t work. Try again.' }, 502)
  }
}
api.get('/tools', async (c) => c.json(await toolStatus(linkOf(c))))
api.get('/tools/callback', async (c) => {
  try {
    return c.redirect('/connected.html#tool-' + (await finishTool(linkOf(c), c.req.query())), 303)
  } catch (error) {
    console.error(
      'Tool sign-in failed:',
      error instanceof SignInError ? error.message : error instanceof Error ? error.name : 'Error',
    )
    return c.redirect('/connected.html#failed', 303)
  }
})
api.post('/tools/:tool/start', (c) =>
  withTool(c, async (tool) => {
    const origin = c.req.header('origin') || new URL(c.req.url).origin
    return c.json({ url: await startTool(c.env.db, c.env.owner, tool, origin) })
  }),
)
api.post('/tools/:tool/items', (c) =>
  withTool(c, async (tool) => {
    const input = z
      .object({ query: z.string().trim().max(200), inside: z.string().max(140).optional() })
      .safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: 'Try a shorter search.' }, 400)
    return c.json(await toolItems(linkOf(c), tool, input.data.query, input.data.inside))
  }),
)
api.post('/tools/:tool/open', (c) =>
  withTool(c, async (tool) => {
    const input = z
      .object({ id: z.string().min(1).max(2048) })
      .safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: 'Choose a file from the list.' }, 400)
    return sendFile(c, await openTool(linkOf(c), tool, input.data.id))
  }),
)
const notionText = z.string().min(1).max(300000)
const notionWrites = {
  save: z.object({
    parent: z.string().max(40),
    title: z.string().trim().min(1).max(200),
    markdown: notionText,
  }),
  add: z.object({ page: z.string().max(40), markdown: notionText }),
}
for (const kind of ['save', 'add'] as const)
  api.post('/tools/notion/' + kind, async (c) => {
    const input = notionWrites[kind].safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: 'This can’t be saved to Notion.' }, 400)
    if (!ready('notion', c.env.secret))
      return c.json({ error: 'Connecting isn’t set up on this site yet.' }, 503)
    const data = input.data
    try {
      const url = await ('page' in data
        ? addToNotion(linkOf(c), data.page, notionMaths(data.markdown))
        : saveToNotion(linkOf(c), data.parent, data.title, notionMaths(data.markdown)))
      return c.json({ url })
    } catch (error) {
      if (error instanceof LinkError) return c.json({ error: error.message }, 400)
      // The text may be there even so, and a second try would add it again.
      return c.json({ error: 'Notion didn’t confirm it. Check Notion before you try again.' }, 502)
    }
  })
api.delete('/tools/:tool', async (c) => {
  const tool = toolId.safeParse(c.req.param('tool'))
  if (!tool.success) return c.notFound()
  await disconnectTool(linkOf(c), tool.data)
  return c.json({ disconnected: true })
})
// Files people attach by link. Only what the link points to is read, without any sign-in.
for (const [path, site, read] of [
  ['/drive', 'Google Drive', readDrive],
  ['/github', 'GitHub', readGitHub],
] as const)
  api.post(path, async (c) => {
    const input = z
      .object({ url: z.string().trim().min(1).max(2048) })
      .safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: 'Enter a ' + site + ' file link.' }, 400)
    try {
      return sendFile(c, await read(input.data.url, c.req.raw.signal))
    } catch (error) {
      if (error instanceof LinkError) return c.json({ error: error.message }, 400)
      return c.json({ error: 'Couldn’t reach ' + site + '. Try again.' }, 502)
    }
  })
api.post('/links', async (c) => {
  const input = z
    .object({ urls: z.array(z.string().max(2048)).min(1).max(20) })
    .safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'Send up to 20 links.' }, 400)
  return c.json({ missing: await missingOnGitHub(input.data.urls, c.req.raw.signal) })
})
api.get('/images/:session/:id', (c) => sendImage(c, c.env.owner, c.req.param('session'), c.req.param('id')))
async function sendImage(c: Call, owner: string, session: string, id: string) {
  if (!identifier.safeParse(session).success || !imageKey.test(id)) return c.notFound()
  const [[row]] = await c.env.db.atomic([
    sql`select data from tandem.draft_images where owner=${owner} and session=${session} and id=${id}`,
  ])
  const data = String(row?.data || '')
  const mime = imageMime(data)
  if (!mime) return c.notFound()
  c.header('Content-Type', mime)
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Cross-Origin-Resource-Policy', 'same-origin')
  return c.body(Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (char) => char.charCodeAt(0)))
}
// What a tab that was away compares with its own copy, and then reads again (ADR-0059).
api.get('/records', async (c) => {
  const [records] = await c.env.db.atomic([
    sql`select id,revision from tandem.sessions where owner=${c.env.owner} and locked=false and metadata is not null`,
  ])
  return c.json({ records })
})
api.get('/records/:id', async (c) => {
  const [record] = await readWorkspace(c.env.db, c.env.owner, false, c.req.param('id'))
  return record ? c.json(record) : c.json({ error: 'That is no longer saved.' }, 404)
})
api.put('/records/:id', async (c) => {
  const patch = patchSchema.safeParse(await c.req.json())
  const id = identifier.safeParse(c.req.param('id'))
  if (!patch.success || !id.success) return c.json({ error: 'Unsupported workspace record.' }, 400)
  const saved = await writeRecord(c.env.db, c.env.owner, id.data, patch.data)
  return saved
    ? c.json(saved)
    : c.json({ error: 'Edited in another tab. Download your copy before reloading.' }, 409)
})
api.get('/sessions/:id/invite', async (c) => {
  const id = identifier.safeParse(c.req.param('id'))
  const role = id.success && (await inviteLink(c.env.db, c.env.owner, id.data))
  return role ? c.json({ role }) : c.json({ shared: false })
})
api.post('/sessions/:id/invite', async (c) => {
  const id = identifier.safeParse(c.req.param('id'))
  const input = await c.req.json()
  const name = displayName(c.env.display).parse(input.name)
  const role = input.role === 'view' ? 'view' : 'edit'
  const token = id.success && (await invite(c.env.db, c.env.owner, id.data, name, role))
  return token ? c.json({ token, role }) : c.json({ error: 'Save the session before sharing it.' }, 404)
})
api.put('/sessions/:id/members/:member', async (c) => {
  const id = identifier.safeParse(c.req.param('id'))
  const member = identifier.safeParse(c.req.param('member'))
  const role = (await c.req.json()).role === 'view' ? 'view' : 'edit'
  const updated =
    id.success && member.success && (await setRole(c.env.db, c.env.owner, id.data, member.data, role))
  return updated ? c.json({ role }) : c.json({ error: 'That person is not in this session.' }, 404)
})
api.delete('/sessions/:id/members/:member', async (c) => {
  const id = identifier.safeParse(c.req.param('id'))
  const member = identifier.safeParse(c.req.param('member'))
  if (id.success && member.success) await removeMember(c.env.db, c.env.owner, id.data, member.data)
  return c.json({ removed: true })
})
api.delete('/sessions/:id/invite', async (c) => {
  await stopSharing(c.env.db, c.env.owner, c.req.param('id'))
  return c.json({ shared: false })
})
api.delete('/sessions/:id/versions/:number', async (c) => {
  const id = identifier.safeParse(c.req.param('id'))
  const number = z.coerce.number().int().min(1).max(2_147_483_647).safeParse(c.req.param('number'))
  if (!id.success || !number.success) return c.json({ error: 'Unsupported version.' }, 400)
  if (await sealed(c, c.env.owner, id.data)) return c.json(lockedError, 423)
  const result = await deleteVersion(c.env.db, c.env.owner, id.data, number.data)
  return result ? c.json(result) : c.json({ error: 'That version is already gone.' }, 404)
})
// The whole session, or only its synthesis (ADR-0026, ADR-0037). Each has its own link.
for (const [path, kind, missing] of [
  ['/sessions/:id/public', 'session', 'Send a message before making a public link.'],
  ['/sessions/:id/document', 'document', 'Save a synthesis before publishing it.'],
] as const) {
  api.get(path, async (c) => {
    const id = identifier.safeParse(c.req.param('id'))
    const page = id.success && (await published(c.env.db, c.env.owner, id.data, kind))
    return c.json(page || { token: null })
  })
  api.post(path, async (c) => {
    const id = identifier.safeParse(c.req.param('id'))
    const name = displayName(c.env.display).parse((await c.req.json()).name)
    const page = id.success && (await publish(c.env.db, c.env.owner, id.data, name, kind))
    return page ? c.json(page) : c.json({ error: missing }, 404)
  })
  api.delete(path, async (c) => {
    await unpublish(c.env.db, c.env.owner, c.req.param('id'), kind)
    return c.json({ token: null })
  })
}
api.post('/join', async (c) => {
  const input = await c.req.json()
  const token = z
    .string()
    .regex(/^[\w-]{16,64}$/)
    .safeParse(input.token)
  const name = displayName(c.env.display).parse(input.name)
  const joined = token.success && (await join(c.env.db, c.env.owner, name, token.data))
  return joined ? c.json(joined) : c.json({ error: 'This invite link is no longer active.' }, 404)
})
// Postgres refuses NUL in text, so a name with one failed invite and join with a 500 (#115).
const displayName = (fallback: string) =>
  z
    .string()
    .trim()
    .min(1)
    .max(80)
    .catch(fallback)
    .transform((name): string => JSON.parse(wellFormedJson(name)))
const shared = (c: { req: { param: (key: string) => string } }) => {
  const owner = identifier.safeParse(c.req.param('owner')),
    id = identifier.safeParse(c.req.param('id'))
  return owner.success && id.success ? { owner: owner.data, id: id.data } : null
}
api.get('/shared/:owner/:id', async (c) => {
  const key = shared(c)
  const after = Math.max(0, Number(c.req.query('after')) || 0)
  const data = key && (await readShared(c.env.db, key.owner, key.id, c.env.owner, after))
  return data ? c.json(data) : c.json({ error: 'You no longer have access to this session.' }, 404)
})
api.post('/shared/:owner/:id/turns', async (c) => {
  const key = shared(c)
  const input = await c.req.json()
  const body = sharedTurns.safeParse(input.messages)
  const name = displayName(c.env.display).parse(input.name)
  if (!key || !body.success) return c.json({ error: 'Unsupported message.' }, 400)
  const saved = await appendTurns(c.env.db, key.owner, key.id, c.env.owner, name, body.data)
  if (saved === 'view') return c.json({ error: 'You can view this session.' }, 403)
  if (saved === 'full') return c.json({ error: sessionFull }, 413)
  if (saved == null) return c.json({ error: 'You no longer have access to this session.' }, 404)
  // Skipped turns answer 200, never 400: a guest's sync requeues the whole batch on any error.
  return c.json({ saved: true, skipped: saved.skipped })
})
const sharedHandle = z
  .string()
  .regex(/^[A-Za-z][\w-]{0,23}$/)
  // The client's built-in and reserved names (src/models.ts:63-64); tests/shared-handles.test.mjs pins both lists.
  .refine((value) => !Object.hasOwn(Object.prototype, value))
  .refine((value) => !/^(you|all|assistant|user|bot|me|model|ai|human)$/i.test(value))
const sharedAgent = z.object({
  family: z.string().min(1).max(40),
  handle: sharedHandle,
  accountId: z.string().max(80).optional(),
  modelId: z.string().max(256).optional(),
  name: z.string().max(160).optional(),
  pricing: z
    .object({
      prompt: z.union([z.string().max(40), z.number()]).optional(),
      completion: z.union([z.string().max(40), z.number()]).optional(),
    })
    .optional(),
})
const comparison = z.object({
  agree: z
    .array(z.object({ point: z.string().max(300), names: z.array(z.string().max(80)).max(8) }))
    .max(5),
  differ: z
    .array(
      z.object({
        point: z.string().max(300),
        views: z.array(z.object({ name: z.string().max(80), view: z.string().max(300) })).max(8),
      }),
    )
    .max(5),
})
const draftFields = z.object({
  // The deleted files this tab has heard of.
  gone: lenient(z.array(z.string().max(80)).max(200)),
  summary: z
    .object({ text: z.string().max(5000), through: z.string().max(80) })
    .nullable()
    .optional()
    .catch(undefined),
  picks: z
    .record(z.string().max(80), z.string().max(80))
    .refine((all) => Object.keys(all).length <= 500)
    .optional()
    .catch(undefined),
  comparisons: z
    .record(z.string().max(80), comparison)
    .refine((all) => Object.keys(all).length <= 40)
    // A card that does not fit is dropped, so it never blocks the guest's other changes.
    .optional()
    .catch(undefined),
  context: z
    .object({
      brief: z.string().max(8000),
      audience: z.string().max(2000),
      constraints: z.string().max(4000),
      format: z.string().max(80),
    })
    // A brief already over a limit (the owner's save has no cap) is left as
    // stored, so it does not block the guest's other changes (#75).
    .optional()
    .catch(undefined),
  workingDraft: z.string().max(200000).nullable().optional(),
  // It becomes a version when it is accepted, so without what a version needs it is dropped whole.
  proposal: lenient(
    z
      .object({ text: z.string(), ...versionFields })
      .passthrough()
      .nullable(),
  ),
  decisions: z.array(z.boolean().nullable()).max(500).optional(),
  team: z.array(sharedAgent).max(24).optional(),
  roles: z
    .record(
      z.string().max(40),
      z.object({
        name: z.string().max(80),
        task: z.string().max(800),
        step: lenient(z.enum(steps)),
        chosen: lenient(z.boolean()),
      }),
    )
    .optional(),
  lead: z.string().max(40).optional(),
  versions: z
    .array(
      z
        .object({ text: z.string().max(200000), ...versionFields })
        .passthrough(),
    )
    .max(20)
    .optional(),
})
api.post('/shared/:owner/:id/draft', async (c) => {
  const key = shared(c)
  const patch = draftFields.safeParse(await c.req.json().catch(() => null))
  if (!key || !patch.success) return c.json({ error: 'Unsupported draft.' }, 400)
  const saved = await saveDraft(c.env.db, key.owner, key.id, c.env.owner, patch.data)
  if (saved === 'forbidden') return c.json({ error: 'You can view this session.' }, 403)
  if (saved === 'full') return c.json({ error: sessionFull }, 413)
  if (saved === 'restore') return c.json({ error: 'Only the owner can restore a version.' }, 403)
  if (saved == null) return c.json({ error: 'You no longer have access to this session.' }, 404)
  return c.json({ saved: true, versions: saved.versions })
})
api.get('/shared/:owner/:id/images/:image', async (c) => {
  const key = shared(c)
  return key && (await access(c.env.db, key.owner, key.id, c.env.owner))
    ? sendImage(c, key.owner, key.id, c.req.param('image'))
    : c.notFound()
})
api.post('/shared/:owner/:id/images/:image', async (c) => {
  const key = shared(c)
  const id = c.req.param('image')
  const { data } = await c.req.json()
  if (!key || !imageKey.test(id) || typeof data !== 'string' || !imageMime(data))
    return c.json({ error: 'Unsupported picture.' }, 400)
  await addImage(c.env.db, key.owner, key.id, c.env.owner, id, data)
  return c.json({ saved: true })
})
api.delete('/shared/:owner/:id/files/:file', async (c) => {
  const key = shared(c)
  const file = c.req.param('file')
  const result =
    key && imageKey.test(file) && (await deleteFile(c.env.db, key.owner, key.id, c.env.owner, file))
  if (result === 'forbidden')
    return c.json({ error: 'Only the person who added it can delete it.' }, 403)
  return result ? c.json(result) : c.json({ error: 'That file is already gone.' }, 404)
})
api.delete('/shared/:owner/:id/member', async (c) => {
  const key = shared(c)
  if (key) await leave(c.env.db, key.owner, key.id, c.env.owner)
  return c.json({ left: true })
})
api.delete('/account', async (c) => {
  const input = z
    .object({ confirm: z.literal('delete my account') })
    .safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'Type “delete my account” to confirm.' }, 400)
  const { db, owner, admin = authAdmin() } = c.env
  // First, so a tab that is still open cannot write anything back (ADR-0007).
  await markDeleted(db, owner, Date.now())
  // Cancels linked tools at their end too, while their tokens can still be read.
  await Promise.allSettled(toolIds.map((tool) => disconnectTool(linkOf(c), tool)))
  if ((await deleteAccount(db, owner, admin)) !== 'deleted')
    return c.json({ error: 'Your data is deleted, but your sign-in isn’t yet. Try again.' }, 502)
  // Housekeeping, so its failure must not look like a failed deletion.
  await purgeDeletionRecords(db).catch(() => console.error('Tandem deletion records not purged'))
  return c.json({ deleted: true })
})
api.post('/oauth/start', async (c) => {
  const id = identifier.safeParse((await c.req.json()).id)
  // Checked first: a key OpenRouter issues but we cannot seal is left behind on the person's account.
  if (!id.success || id.data === builtin || providerOf(id.data) || !usableSecret(c.env.secret))
    return c.json({ error: 'Connecting isn’t set up on this site yet.' }, 503)
  // The public address people return to. c.req.url is Amplify's internal one (see rejectedOrigin).
  const origin = c.req.header('origin') || new URL(c.req.url).origin
  return c.json({ url: await start(c.env.db, c.env.owner, id.data, origin) })
})
api.get('/oauth/callback', async (c) => {
  const { code, state } = c.req.query()
  try {
    if (!state || !code) throw new SignInError('Not approved')
    const id = await finish(c.env.db, c.env.owner, c.env.secret, code, state)
    return c.redirect('/connected.html#' + encodeURIComponent(id), 303)
  } catch (error) {
    // Database errors can contain details, so only our own messages are logged.
    console.error(
      'OpenRouter sign-in failed:',
      error instanceof SignInError ? error.message : error instanceof Error ? error.name : 'Error',
    )
    return c.redirect('/connected.html#failed', 303)
  }
})
// A person's own API key (ADR-0071). It is tried before it is stored, and never sent back.
const ownKey = z.object({ key: z.string().trim().regex(/^[\x21-\x7e]{16,500}$/) })
api.put('/accounts/:id/key', async (c) => {
  const id = c.req.param('id')
  const provider = identifier.safeParse(id).success && providerOf(id)
  if (!provider) return c.json({ error: 'Account not found.' }, 404)
  const { db, owner, secret } = c.env
  if (!usableSecret(secret)) return c.json({ error: 'Connecting isn’t set up on this site yet.' }, 503)
  const input = ownKey.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'That doesn’t look like an API key. Copy the whole key.' }, 400)
  try {
    const signal = AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(20000)])
    await providerModels(provider, input.data.key, signal)
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e
    // Not 401: nothing was connected, so nobody is signed out.
    return c.json({ error: e.message }, e.status === 401 ? 400 : 502)
  }
  if (!(await saveKey(db, owner, id, secret, input.data.key))) return c.json({ error: 'Account not found.' }, 404)
  return c.json({ connected: true })
})
api.delete('/accounts/:id', async (c) => {
  await unlink(c.env.db, c.env.owner, c.req.param('id'))
  return c.json({ disconnected: true })
})
// Fields of OpenRouter GET /api/v1/key that we pass on; zod drops the rest.
// https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key
const keyInfo = z.object({
  data: z.object({
    limit: z.number().nullable(),
    limit_remaining: z.number().nullable(),
    usage: z.number(),
    expires_at: z.string().nullish(),
    is_free_tier: z.boolean(),
  }),
})
api.get('/accounts/:id/limits', async (c) => {
  const { db, owner, secret } = c.env
  const id = c.req.param('id')
  // Only OpenRouter says what a key has left, and only OpenRouter's keys may go there.
  const key = identifier.safeParse(id).success && !providerOf(id) && (await loadKey(db, owner, id, secret))
  if (!key) return c.json({ error: 'Account not found.' }, 404)
  let result
  try {
    result = await fetch('https://openrouter.ai/api/v1/key', {
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + key.value },
      signal: AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(10000)]),
    })
  } catch {
    return c.json({ error: 'OpenRouter is unreachable or timed out.' }, 502)
  }
  // A GET changes nothing: the stored key stays even if OpenRouter rejects it.
  if (result.status === 401) return c.json({ error: 'Sign in to OpenRouter again.' }, 401)
  const info = keyInfo.safeParse(result.ok ? await result.json().catch(() => null) : null)
  if (!info.success) return c.json({ error: 'OpenRouter could not complete this request.' }, 502)
  const data = info.data.data
  return c.json({
    limit: data.limit,
    limitRemaining: data.limit_remaining,
    usage: data.usage,
    expiresAt: data.expires_at ?? null,
    isFreeTier: data.is_free_tier,
  })
})
// A picture from an image model, on the person's own account (ADR-0063). Most take longer than one request
// may, so the browser starts a job and asks until it is done.
const pictureRequest = z.object({
  accountId: identifier,
  model: z.string().min(3).max(256),
  prompt: z.string().min(1).max(8000),
  shape: z
    .string()
    .regex(/^[\d.]{1,5}:[\d.]{1,5}$/)
    .optional(),
  references: z
    .array(z.string().refine((value) => !!imageMime(value)))
    .max(maxPhotos)
    .optional(),
})
const pictureJob = z.object({ accountId: identifier, job: z.string().regex(jobId) })
api.post('/pictures', (c) => picture(c, pictureRequest, draw))
api.post('/pictures/job', (c) => picture(c, pictureJob, (key, { job }, signal) => collect(key, job, signal)))
async function picture<T extends { accountId: string }>(
  c: Call,
  fields: z.ZodType<T>,
  act: (
    key: string,
    input: T,
    signal: AbortSignal,
  ) => Promise<{ job: string } | { picture: Uint8Array<ArrayBuffer>; type: string; tokens: number } | undefined>,
) {
  const input = fields.safeParse(await c.req.json())
  if (!input.success) return c.json({ error: 'Invalid model or prompt size.' }, 400)
  const { db, owner, secret } = c.env
  const { accountId } = input.data
  if (providerOf(accountId)) return c.json({ error: 'This account doesn’t make pictures.' }, 400)
  const key = await loadKey(db, owner, accountId, secret)
  if (!key) return c.json({ error: 'Sign in to OpenRouter.' }, 401)
  try {
    const signal = AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(longestReply)])
    const made = await act(key.value, input.data, signal)
    if (!made || 'job' in made) return c.json(made || { working: true })
    if (made.tokens) await recordAccount(db, owner, accountId, made.tokens)
    return new Response(made.picture, {
      headers: {
        'Content-Type': made.type,
        'Content-Disposition': 'attachment',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (e) {
    if (e instanceof LinkError) return c.json({ error: e.message }, 502)
    if (!(e instanceof PictureError)) throw e
    if (e.status === 401) await unlink(db, owner, accountId, key.sealed)
    return c.json({ error: e.message }, e.status as 502)
  }
}
const completion = z.object({
  accountId: identifier,
  model: z.string().min(3).max(256),
  prompt: z.string().min(1).max(mostRead),
  // Room for the answer in tokens, for a model that reads and writes little in one request.
  longest: z.number().int().min(256).max(16000).optional(),
  images: z
    .array(z.string().refine((value) => !!imageMime(value)))
    .max(maxPhotos)
    .optional(),
  // Set for chat replies only. Titles, comparisons and summaries use the same route and must not search.
  search: z.boolean().optional(),
  // The reply reviews another model's work. Only included models can be made to look things up.
  check: z.boolean().optional(),
})
// OpenRouter runs the search and bills the person's own account. Exa is the one engine that obeys max_uses
// for every model (ADR-0041).
const openRouterSearch = {
  type: 'openrouter:web_search',
  parameters: { engine: 'exa', max_results: 5, max_uses: 2, max_characters: 2000 },
}
/** A reply, sent on as it is written. */
function answer(c: Call, body: ReadableStream<Uint8Array>) {
  c.header('Cache-Control', 'no-cache, no-store, no-transform')
  c.header('X-Accel-Buffering', 'no')
  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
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
      const { prompt, images } = request.data!
      if (prompt.length > BUDGET) return c.json({ error: 'Invalid model or prompt size.' }, 400)
      // For one request. The browser asks for the rest of a longer reply (ADR-0056).
      const longest = 8000
      const held = await reserve(db, owner, estimate(prompt, images) + longest)
      if (!held) {
        const { used, limit } = await usage(db, owner)
        if (used >= limit) return c.json({ error: tokensSpent }, 429)
        return c.json(
          {
            error: 'Tandem’s included models have reached today’s limit. Try again after midnight UTC.',
          },
          429,
        )
      }
      return answer(
        c,
        steady(
          relay(
            languageModel,
            prompt,
            images,
            longest,
            AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(longestReply)]),
            (tokens) => settle(db, owner, held, tokens),
            kind === 'reply' && request.data!.search && searchable(input.model)
              ? { db, owner, find: webSearch, check: request.data!.check }
              : undefined,
          ),
          input.model,
        ),
      )
    }
    const key = await loadKey(db, owner, input.accountId, secret)
    const provider = providerOf(input.accountId)
    if (!key) return c.json({ error: provider ? 'Connect ' + provider.name + ' again.' : 'Sign in to OpenRouter.' }, 401)
    // One limit for both tries.
    const signal = AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(models ? 20000 : longestReply)])
    // Room for models that think before they answer. The person's own key limit caps the cost.
    const most = Math.min(kind === 'reply' ? 8000 : 16000, request.data?.longest ?? 16000)
    const messages = [
      {
        role: 'user',
        content: request.data?.images?.length
          ? [
              { type: 'text', text: request.data.prompt },
              ...request.data.images.map((url) => ({ type: 'image_url', image_url: { url } })),
            ]
          : input.prompt,
      },
    ]
    const streamed = (from: ReadableStream<Uint8Array<ArrayBuffer>>) =>
      steady(
        countTokens(from, (tokens) => recordAccount(db, owner, input.accountId, tokens)),
        input.model,
      )
    if (provider)
      try {
        if (models) return c.json({ data: await providerModels(provider, key.value, signal) })
        return answer(c, streamed(await providerReply(provider, key.value, { model: input.model, messages, most }, signal)))
      } catch (e) {
        if (!(e instanceof ProviderError)) throw e
        if (e.status === 401) await unlink(db, owner, input.accountId, key.sealed)
        return c.json({ error: e.message }, e.status)
      }
    const ask = (search: boolean) =>
      fetch(
        'https://openrouter.ai/api/v1/' + (models ? 'models/user' : 'chat/completions'),
        {
          method: models ? 'GET' : 'POST',
          redirect: 'error',
          headers: { Authorization: 'Bearer ' + key.value, 'Content-Type': 'application/json' },
          signal,
          body: models
            ? undefined
            : JSON.stringify({
                model: input.model,
                max_tokens: most,
                stream: true,
                ...(search && { tools: [openRouterSearch] }),
                messages,
              }),
        },
      )
    let result
    try {
      const search = kind === 'reply' && !!request.data?.search
      result = await ask(search)
      // Some models take no tools, and OpenRouter then refuses the whole request.
      if (search && (result.status === 400 || result.status === 404)) result = await ask(false)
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
    return models
      ? c.json({ data: await withPictures((await result.json()).data || [], signal) })
      : answer(c, streamed(result.body))
  })
}
