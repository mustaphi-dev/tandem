import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { current, setAside } from '../core/turns.ts'
import { safeSources } from '../core/search.ts'
import type { Comparison, PublicPage, Turn } from '../core/types.ts'
import { wellFormedJson, type Database } from './database.ts'

const firstName = (name: unknown) =>
  String(name || '')
    .trim()
    .split(/\s+/)[0]
    .slice(0, 40)

type Metadata = {
  title?: string
  picks?: Record<string, string>
  comparisons?: Record<string, Comparison>
}
/** Everything the public page shows. Fields are listed one by one, so a new private field stays private. */
export function publicPage(
  metadata: Metadata,
  turns: Turn[],
  synthesis: string | undefined,
  owner: { id: string; name: string },
): Omit<PublicPage, 'created'> {
  const everything = current(turns)
  const aside = setAside(everything, metadata.picks)
  const shown = everything.filter((m) => !aside.has(m.id) && !m.error)
  // Positions replace the saved ids, which nobody outside the session needs.
  const place = new Map(shown.map((m, i) => [m.id, i]))
  const messages = shown.map((m) => {
    const person = m.author === 'You'
    return {
      person,
      author: person
        ? m.byId && m.byId !== owner.id
          ? firstName(m.by) || 'Guest'
          : owner.name
        : String(m.author).slice(0, 80),
      ...(!person && m.family ? { family: String(m.family) } : {}),
      ...(!person && !m.live && !m.manual ? { simulated: true } : {}),
      ...(m.manual ? { imported: true } : {}),
      text: String(m.text || ''),
      // Files stay private. Only how many there were is shown.
      ...(m.attachments?.length ? { files: m.attachments.length } : {}),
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
    if (at !== undefined && !(asked && metadata.picks?.[asked.id]))
      comparisons[at] = { agree: value.agree, differ: value.differ }
  }
  return {
    title: String(metadata.title || 'Session').slice(0, 200),
    by: owner.name,
    messages,
    comparisons,
    ...(synthesis ? { synthesis } : {}),
  }
}

export async function publish(db: Database, owner: string, session: string, name: string) {
  const [[record], turns, [version]] = await db.atomic([
    sql`select metadata from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
    sql`select body from tandem.turns where owner=${owner} and session=${session} order by seq`,
    sql`select body from tandem.versions where owner=${owner} and session=${session} order by number desc limit 1`,
  ])
  if (!record || !turns.length) return null
  const page = publicPage(
    JSON.parse(String(record.metadata)),
    turns.map((t) => JSON.parse(String(t.body))),
    version && JSON.parse(String(version.body)).text,
    { id: owner, name: firstName(name) },
  )
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url')
  // Updating keeps the link. The session check repeats, so a deletion in between wins.
  const [[row]] = await db.atomic([
    sql`insert into tandem.public_pages(token,owner,session,created,body) select ${token}::text,${owner}::text,${session}::text,${Date.now()}::bigint,${wellFormedJson(page)}::text where exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata is not null) on conflict (owner,session) do update set created=excluded.created, body=excluded.body returning token,created`,
  ])
  return row ? { token: String(row.token), created: Number(row.created) } : null
}
export async function published(db: Database, owner: string, session: string) {
  const [[row]] = await db.atomic([
    sql`select token,created from tandem.public_pages where owner=${owner} and session=${session}`,
  ])
  return row ? { token: String(row.token), created: Number(row.created) } : null
}
export async function unpublish(db: Database, owner: string, session: string) {
  await db.atomic([sql`delete from tandem.public_pages where owner=${owner} and session=${session}`])
}

const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers })
export const publicRoute = /^\/api\/public\/([\w-]{24})(\/report)?$/
const reportFields = z.object({
  reason: z.enum(['illegal', 'personal', 'other']),
  detail: z.string().trim().max(1000).default(''),
})
// ponytail: 50 reports a page are kept, then dropped. Add a rate limit if someone floods it.
const maxReports = 50

/** The only requests answered without signing in: read one public page, or report it. */
export async function servePublic(db: Database, request: Request, token: string, report: boolean) {
  if (!report && request.method === 'GET') {
    const [[row]] = await db.atomic([
      sql`select body,created from tandem.public_pages where token=${token}`,
    ])
    return row
      ? reply({ ...JSON.parse(String(row.body)), created: Number(row.created) })
      : reply({ error: 'This page is no longer public.' }, 404)
  }
  if (!report || request.method !== 'POST') return reply({ error: 'Not found.' }, 404)
  if (request.headers.get('X-Tandem') !== '1' || Number(request.headers.get('content-length')) > 8000)
    return reply({ error: 'Unsupported report.' }, 400)
  const input = reportFields.safeParse(await request.json().catch(() => null))
  if (!input.success) return reply({ error: 'Unsupported report.' }, 400)
  const entry = wellFormedJson([{ ...input.data, time: Date.now() }])
  const [[found]] = await db.atomic([
    sql`update tandem.public_pages set reports=case when jsonb_array_length(reports::jsonb) < ${maxReports}::int then (reports::jsonb || ${entry}::jsonb)::text else reports end where token=${token} returning session`,
  ])
  if (!found) return reply({ error: 'This page is no longer public.' }, 404)
  // The operator finds the report in the database. The log carries no content.
  console.warn('Tandem public page reported', input.data.reason, 'in session', found.session)
  return reply({ reported: true })
}
