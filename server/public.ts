import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { corrected, current, setAside } from '../core/turns.ts'
import { imageKey, imageMime } from '../core/images.ts'
import { safeSources } from '../core/search.ts'
import type { Attachment, Agent, Comparison, PublicPage, Turn, Version } from '../core/types.ts'
import { labels } from '../src/models.ts'
import { wellFormedJson, type Database } from './database.ts'
import { readCapped } from './drive.ts'
import { unpack } from './unpack.ts'

const firstName = (name: unknown) =>
  String(name || '')
    .trim()
    .split(/\s+/)[0]
    .slice(0, 40)

type Metadata = {
  title?: string
  picks?: Record<string, string>
  comparisons?: Record<string, Comparison>
  team?: Agent[]
  attachments?: Attachment[]
  context?: { files?: Attachment[] }
}
/** Everything the public page shows. Fields are listed one by one, so a new private field stays private. */
export function publicPage(
  metadata: Metadata,
  turns: Turn[],
  synthesis: string | undefined,
  owner: { id: string; name: string },
  // The pictures that exist now. One that is added later under a name in a message was never seen by the owner.
  stored: Set<string>,
): Omit<PublicPage, 'created'> {
  const everything = current(turns)
  const aside = setAside(everything, metadata.picks)
  const shown = everything.filter((m) => !aside.has(m.id) && !m.error)
  // Positions replace the saved ids, which nobody outside the session needs.
  const place = new Map(shown.map((m, i) => [m.id, i]))
  const redone = corrected(shown)
  // The names people see in the session.
  const names = labels({ team: Array.isArray(metadata.team) ? metadata.team : [], roles: {}, messages: everything })
  const name = (handle: string) => names.get(handle) || handle
  // A guest's message can call any file a model's picture, so one that a person attached is never shown.
  const own = new Set(
    [metadata.attachments, metadata.context?.files, ...turns.map((m) => (m.author === 'You' || m.manual ? m.attachments : []))]
      .flatMap((files) => files || [])
      .map((file) => file.id),
  )
  const messages = shown.map((m) => {
    const person = m.author === 'You'
    const pictures = (m.attachments || []).flatMap((a) =>
      !person && !m.manual && a.kind === 'image' && a.ai && stored.has(a.id) && !own.has(a.id)
        ? { id: a.id, name: String(a.name).slice(0, 150) }
        : [],
    )
    const files = (m.attachments?.length || 0) - pictures.length
    return {
      person,
      author: person
        ? m.byId && m.byId !== owner.id
          ? firstName(m.by) || 'Guest'
          : owner.name
        : String(m.manual ? m.author : name(m.author)).slice(0, 80),
      ...(!person && m.family ? { family: String(m.family) } : {}),
      ...(!person && !m.live && !m.manual ? { simulated: true } : {}),
      ...(m.manual ? { imported: true } : {}),
      ...(redone.has(m.id) ? { earlier: true } : {}),
      text: String(m.text || ''),
      // Files stay private. Only how many there were is shown.
      ...(files ? { files } : {}),
      ...(pictures.length ? { pictures } : {}),
      ...(!person && m.sources?.length
        ? { sources: safeSources(m.sources).map(({ title, url }) => ({ title, url })) }
        : {}),
    }
  })
  const comparisons: PublicPage['comparisons'] = {}
  for (const [id, value] of Object.entries(metadata.comparisons || {})) {
    const at = place.get(id)
    // A comparison names every model in its round, so it goes when one answer was chosen.
    const asked = everything
      .slice(
        0,
        everything.findIndex((m) => m.id === id),
      )
      .findLast((m) => m.author === 'You')
    // Cards for other rounds were made before they were limited to Parallel.
    if (at !== undefined && asked?.parallel && value.differ.length && !metadata.picks?.[asked.id])
      comparisons[at] = {
        agree: value.agree,
        differ: value.differ.map((d) => ({ ...d, views: d.views.map((v) => ({ ...v, name: name(v.name) })) })),
      }
  }
  const pictures = messages.flatMap((m) => (m.pictures || []).map((p) => p.id))
  // The synthesis can hold a photo too, and what a person attached is not shown here.
  // A name stops at the next ![, so that text full of them is read only once.
  const text = synthesis?.replace(/!\[(?:(?!!\[)[^\]\n])*\]\(images\/([a-f0-9]{16})\)/g, (line, id) => (pictures.includes(id) ? line : '')).trim()
  return {
    title: String(metadata.title || 'Session').slice(0, 200),
    by: owner.name,
    messages,
    comparisons,
    pictures,
    ...(text ? { synthesis: text } : {}),
  }
}

/** The latest saved synthesis on its own, with the images it uses. */
export function publicDocument(
  title: unknown,
  versions: Pick<Version, 'text' | 'tag' | 'cover'>[],
  by: string,
  stored: Set<string>,
): Omit<PublicPage, 'created'> | null {
  const latest = versions.at(-1)
  if (!latest?.text.trim()) return null
  const images = Array.from(latest.text.matchAll(/\(images\/([a-f0-9]{16})\)/g), (m) => m[1])
  if (typeof latest.cover === 'string') images.push(latest.cover)
  return {
    title: String(title || 'Synthesis').slice(0, 200),
    by,
    messages: [],
    comparisons: {},
    synthesis: latest.text,
    document: {
      // Text a model wrote keeps its label after someone edits it.
      ai: versions.some((v) => v.tag?.startsWith('Synthesis')),
      ...(latest.cover && (latest.cover === true || stored.has(latest.cover)) ? { cover: latest.cover } : {}),
      images: [...new Set(images)].filter((id) => stored.has(id)),
    },
  }
}

export type Kind = 'session' | 'document'
const table = (kind: Kind) =>
  sql.raw(kind === 'document' ? 'tandem.public_documents' : 'tandem.public_pages')

export async function publish(
  db: Database,
  owner: string,
  session: string,
  name: string,
  kind: Kind = 'session',
) {
  // Stored only if what it shows is still what was read. So someone who deletes their account in between
  // is not on the page (ADR-0004), and a synthesis without versions, which has no button to turn its
  // page off, gets none (ADR-0039). Messages that arrived since do not matter.
  for (let tries = 0; tries < 3; tries++) {
    const [[record], turns, versions, pictures] = await db.atomic([
      sql`select metadata from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
      sql`select body,seq from tandem.turns where owner=${owner} and session=${session} order by seq`,
      sql`select body from tandem.versions where owner=${owner} and session=${session} order by number`,
      sql`select id from tandem.draft_images where owner=${owner} and session=${session}`,
    ])
    if (!record) return null
    const stored = new Set(pictures.map((row) => String(row.id)))
    const metadata = JSON.parse(String(record.metadata))
    const saved: Version[] = versions.map((v) => JSON.parse(String(v.body)))
    const by = firstName(name)
    const page =
      kind === 'document'
        ? publicDocument(metadata.title, saved, by, stored)
        : turns.length
          ? publicPage(
              metadata,
              turns.map((t) => JSON.parse(String(t.body))),
              saved.at(-1)?.text,
              { id: owner, name: by },
              stored,
            )
          : null
    if (!page) return null
    const token = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url')
    const [shown, now] =
      kind === 'document'
        ? [
            versions,
            sql`select md5(coalesce(string_agg(body,'' order by number),'')) from tandem.versions where owner=${owner} and session=${session}`,
          ]
        : [
            turns,
            sql`select md5(coalesce(string_agg(body,'' order by seq),'')) from tandem.turns where owner=${owner} and session=${session} and seq<=${Number(turns.at(-1)?.seq ?? 0)}::bigint`,
          ]
    const read = createHash('md5').update(shown.map((row) => row.body).join('')).digest('hex')
    // Updating keeps the link. The session check repeats, so a deletion in between wins.
    const [held, [row]] = await db.atomic([
      sql`select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata is not null for update`,
      sql`insert into ${table(kind)}(token,owner,session,created,body) select ${token}::text,${owner}::text,${session}::text,${Date.now()}::bigint,${wellFormedJson(page)}::text where exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata is not null) and (${now})=${read} on conflict (owner,session) do update set created=excluded.created, body=excluded.body returning token,created`,
    ])
    if (row) return { token: String(row.token), created: Number(row.created) }
    if (!held.length) return null
  }
  throw new Error('Public page lost to concurrent writes')
}
export async function published(db: Database, owner: string, session: string, kind: Kind = 'session') {
  const [[row]] = await db.atomic([
    sql`select token,created from ${table(kind)} where owner=${owner} and session=${session}`,
  ])
  return row ? { token: String(row.token), created: Number(row.created) } : null
}
export async function unpublish(db: Database, owner: string, session: string, kind: Kind = 'session') {
  await db.atomic([sql`delete from ${table(kind)} where owner=${owner} and session=${session}`])
}

const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers })
export const publicRoute = /^\/api\/public\/([\w-]{24})(?:\/(report|images\/[a-f0-9]{16}))?$/
const reportFields = z.object({
  reason: z.enum(['illegal', 'personal', 'other']),
  detail: z.string().trim().max(1000).default(''),
})
// ponytail: 50 reports a page are kept, then dropped. Add a rate limit if someone floods it.
const maxReports = 50

async function publicImage(db: Database, token: string, id: string) {
  // Only an image the published text uses, or a picture a model made in the shared chat, and only while the page is public.
  const [[row]] = await db.atomic([
    sql`select i.data from tandem.public_documents d join tandem.draft_images i on i.owner=d.owner and i.session=d.session and i.id=${id} where d.token=${token} and d.body::jsonb->'document'->'images' ? ${id}::text union all select i.data from tandem.public_pages p join tandem.draft_images i on i.owner=p.owner and i.session=p.session and i.id=${id} where p.token=${token} and p.body::jsonb->'pictures' ? ${id}::text`,
  ])
  const data = String(row?.data || '')
  const mime = imageMime(data)
  if (!mime) return reply({ error: 'Not found.' }, 404)
  return new Response(Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'), {
    headers: { ...headers, 'Content-Type': mime },
  })
}

/** The only requests answered without signing in: read one public page or its images, or report it. */
export async function servePublic(db: Database, request: Request, token: string, part = '') {
  const report = part === 'report'
  if (part && !report)
    return request.method === 'GET'
      ? publicImage(db, token, part.slice('images/'.length))
      : reply({ error: 'Not found.' }, 404)
  if (!report && request.method === 'GET') {
    const [[row]] = await db.atomic([
      sql`select body,created from tandem.public_pages where token=${token} union all select body,created from tandem.public_documents where token=${token}`,
    ])
    return row
      ? reply({ ...JSON.parse(String(row.body)), created: Number(row.created) })
      : reply({ error: 'This page is no longer public.' }, 404)
  }
  if (!report || request.method !== 'POST') return reply({ error: 'Not found.' }, 404)
  if (request.headers.get('X-Tandem') !== '1' || Number(request.headers.get('content-length')) > 8000)
    return reply({ error: 'Unsupported report.' }, 400)
  // The header can be missing or wrong, so the limit is applied while reading too.
  const body = await readCapped(new Response(unpack(request).body), 8000, 'Too long.')
    .then((data) => JSON.parse(new TextDecoder().decode(data)))
    .catch(() => null)
  const input = reportFields.safeParse(body)
  if (!input.success) return reply({ error: 'Unsupported report.' }, 400)
  const entry = wellFormedJson([{ ...input.data, time: Date.now() }])
  const [[page], [document]] = await db.atomic(
    (['session', 'document'] as const).map(
      (kind) =>
        sql`update ${table(kind)} set reports=case when jsonb_array_length(reports::jsonb) < ${maxReports}::int then (reports::jsonb || ${entry}::jsonb)::text else reports end where token=${token} returning session`,
    ),
  )
  const found = page || document
  if (!found) return reply({ error: 'This page is no longer public.' }, 404)
  // The operator finds the report in the database. The log carries no content.
  console.warn('Tandem public page reported', input.data.reason, 'in session', found.session)
  return reply({ reported: true })
}
