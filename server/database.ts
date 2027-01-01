import { pgSchema, text, bigint, PgDialect, type PgDatabase } from 'drizzle-orm/pg-core'
import { eq, and, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { imageKey, imageMime } from '../core/images.ts'
import { forgetFile, goneFrom, withoutCopies, withoutFile } from '../core/files.ts'
import type { Attachment, Session } from '../core/types.ts'
const schema = pgSchema('tandem')
const owner = () => text('owner').notNull()
const sessions = schema.table('sessions', {
  owner: owner(),
  id: text('id').notNull(),
  revision: text('revision').notNull(),
  metadata: text('metadata'),
  updated: bigint('updated', { mode: 'number' }).notNull(),
})
export const accounts = schema.table('accounts', {
  owner: owner(),
  id: text('id').notNull(),
  sealed: text('sealed').notNull(),
})
export const challenges = schema.table('challenges', {
  owner: owner(),
  state: text('state').notNull(),
  account: text('account').notNull(),
  verifier: text('verifier').notNull(),
  expires: bigint('expires', { mode: 'number' }).notNull(),
})
type Query = { sql: string; params: unknown[] }
// Runs every query in one transaction and returns each result's rows.
type Batch = (queries: Query[]) => Promise<Record<string, unknown>[][]>
const dialect = new PgDialect()
export function database(orm: PgDatabase<any>, batch: Batch) {
  const atomic = (queries: SQL[]) => batch(queries.map((q) => dialect.sqlToQuery(q)))
  return { orm, atomic }
}
export type Database = ReturnType<typeof database>
export const patchSchema = z.object({
  revision: z.string().max(64),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  uploads: z
    .record(
      z.string().regex(imageKey),
      z.string().refine((value) => !!imageMime(value)),
    )
    .optional(),
  messages: z
    .array(z.object({ id: z.string(), author: z.string(), text: z.string() }).passthrough())
    .max(5000),
  versions: z.array(
    z
      .object({
        number: z.number().int().positive(),
        tag: z.string(),
        time: z.number(),
        text: z.string(),
      })
      .passthrough(),
  ),
})
export type Patch = z.infer<typeof patchSchema>
// Also listed in writeRecord's SQL. saveDraft writes these together (server/sharing.ts).
const modelFields = ['team', 'roles', 'lead', 'target']
// Postgres JSON functions refuse \u0000 and lone surrogate escapes, so they are read as \ufffd.
const readable = sql`regexp_replace(${sessions.metadata}, '\\\\u(0000|[dD][89a-fA-F][0-9a-fA-F]{2})', '\\\\ufffd', 'g')::json`
const storedGone = sql`case when position('"gone"' in ${sessions.metadata})>0 then (${readable}->'gone')::text end`
/** The owner's save without the files deleted from the session meanwhile. The stored list is kept. */
function withoutGone(patch: Patch, gone: unknown): Patch {
  if (!patch.metadata || !Array.isArray(gone) || !gone.length) return patch
  const { gone: sent, ...rest } = patch.metadata as Partial<Session>
  const heard = Array.isArray(sent) ? sent : []
  const metadata = goneFrom(rest, gone).reduce(forgetFile, rest as Partial<Session>)
  // A summary from a tab that has not heard of every deleted file can repeat what one said.
  metadata.summary = gone.every((id) => heard.includes(id)) ? rest.summary : undefined
  metadata.gone = [...new Set([...gone, ...heard])].slice(-200)
  return {
    ...patch,
    metadata,
    messages: goneFrom(patch.messages, gone).reduce(
      (turns, id) => turns.map((turn) => withoutFile(turn as typeof turn & { attachments?: Attachment[] }, id)),
      patch.messages,
    ),
    versions: goneFrom(patch.versions, gone).reduce(withoutCopies, patch.versions),
  }
}
export async function writeRecord(db: Database, user: string, id: string, patch: Patch) {
  if (!patch.revision || !patch.metadata) return write(db, user, id, patch)
  // A guest's delete adds to `gone` and keeps the revision (ADR-0028), so the list is read first and
  // the save is written only while it is still the same.
  for (let tries = 0; tries < 3; tries++) {
    const [[row]] = await db.atomic([
      sql`select ${storedGone} as gone from ${sessions} where ${sessions.owner}=${user} and ${sessions.id}=${id} and ${sessions.revision}=${patch.revision}`,
    ])
    if (!row) return null
    const gone = row.gone == null ? null : String(row.gone)
    const saved = await write(db, user, id, withoutGone(patch, gone && JSON.parse(gone)), gone)
    if (saved) return saved
  }
  return null
}
async function write(db: Database, user: string, id: string, patch: Patch, gone?: string | null) {
  const token = crypto.randomUUID(),
    now = Date.now(),
    expected = patch.revision
  const metadata = patch.metadata && JSON.stringify(patch.metadata)
  const match = and(eq(sessions.owner, user), eq(sessions.id, id), eq(sessions.revision, token))
  // ADR-0013: a save without `team` keeps the stored model fields, read in the same UPDATE.
  // The patch is spliced in as text. Postgres JSON functions refuse \u0000 and lone surrogate
  // escapes (\ud800-\udfff), which JSON.stringify writes, so only the stored row is parsed, with
  // those escapes read as \ufffd. JSON.stringify writes valid pairs as raw UTF-8, never escaped.
  // The regex does not know about escapes: a model field whose text is a literal backslash and
  // "u0000" (stored as \\u0000) comes back as the text \ufffd. Not an exact round trip.
  let update: string | SQL | null = metadata
  if (patch.metadata && !Object.hasOwn(patch.metadata, 'team')) {
    const rest = JSON.stringify(
      Object.fromEntries(Object.entries(patch.metadata).filter(([key]) => !modelFields.includes(key))),
    )
    const tail = rest === '{}' ? '}' : ',' + rest.slice(1)
    update = sql`coalesce((select '{' || string_agg(to_json(key)::text || ':' || value::text, ',') || ${tail} from json_each(${readable}) where key in ('team','roles','lead','target')), ${rest})`
  }
  // The CAS and dependent writes execute in one transaction. The random
  // revision guards every statement, including deletes from a stale tab.
  const first = expected
    ? db.orm
        .update(sessions)
        .set({ revision: token, metadata: update, updated: now })
        .where(
          and(
            eq(sessions.owner, user),
            eq(sessions.id, id),
            eq(sessions.revision, expected),
            gone === undefined ? undefined : sql`${storedGone} is not distinct from ${gone}::text`,
          ),
        )
        .returning({ revision: sessions.revision })
    : db.orm
        .insert(sessions)
        .values({ owner: user, id, revision: token, metadata, updated: now })
        .onConflictDoNothing()
        .returning({ revision: sessions.revision })
  const guard = sql`exists (select 1 from ${sessions} where ${match})`
  const queries: SQL[] = [first.getSQL()]
  if (!metadata) {
    for (const table of [
      'turns',
      'versions',
      'draft_images',
      'invites',
      'members',
      'public_pages',
      'public_documents',
    ])
      queries.push(
        sql`delete from ${sql.raw('tandem.' + table)} where owner=${user} and session=${id} and ${guard}`,
      )
  } else {
    // A file and the draft that references it commit under the same revision guard.
    const images = patch.metadata?.images
    if (images && typeof images === 'object') {
      // A picture that a guest sent is in a message, and this tab may not know it yet.
      // Ids come from the client. Only the format it generates reaches ::json (#115).
      const keep = JSON.stringify(Object.keys(images).filter((key) => imageKey.test(key)))
      queries.push(
        sql`delete from tandem.draft_images where owner=${user} and session=${id} and id not in (select json_array_elements_text(${keep}::json)) and not exists (select 1 from tandem.turns t where t.owner=${user} and t.session=${id} and position(draft_images.id in t.body)>0) and ${guard}`,
      )
      for (const [key, data] of Object.entries(patch.uploads || {})) {
        if (Object.hasOwn(images, key))
          queries.push(
            sql`insert into tandem.draft_images(owner,session,id,data) select ${user}::text,${id}::text,${key}::text,${data}::text where ${guard} on conflict do nothing`,
          )
      }
    }
    // Chunks keep each bound JSON parameter a manageable size for bulk imports.
    for (const part of chunks(patch.messages))
      queries.push(
        sql`insert into tandem.turns(owner,session,id,body) select ${user}::text,${id}::text,t.value->>'id',t.value::text from json_array_elements(${part}::json) with ordinality as t(value,n) where ${guard} order by t.n on conflict do nothing`,
      )
    for (const version of patch.versions)
      queries.push(insertVersion(user, id, version, patch.metadata?.dropped, guard))
  }
  const results = await db.atomic(queries)
  if (!results[0].length) return null
  // The versions are the last queries, one each.
  const added = metadata ? results.slice(results.length - patch.versions.length) : []
  return { revision: token, versions: added.map(([row]) => Number(row.number)) }
}
// Numbers from here on were sent by a client before the server chose them. They are passed over, not counted.
const highest = 1_000_000
/**
 * Saves a version under the next free number and returns that number (ADR-0052). A version that is
 * already saved keeps its number, so a save can be sent again: it has the same time, and either the
 * same number (a deleted file may have changed its text) or the same text. The caller's transaction
 * must have updated the session's row first, so that two saves never choose the same number.
 */
export function insertVersion(
  owner: string,
  session: string,
  version: Patch['versions'][number],
  dropped: unknown,
  guard: SQL,
) {
  const used = (Array.isArray(dropped) ? dropped : []).filter((n) => Number.isInteger(n) && n > 0 && n < 2 ** 31)
  const body = wellFormedJson({ ...version, number: undefined })
  // The number goes in front as text, so the rest stays exactly as it was sent.
  // ponytail: one statement per version. Batch them if someone imports thousands.
  return sql`with sent as (select v->>'tag' as tag, v->>'text' as text, (v->>'time')::numeric::bigint as created from (select ${body}::json as v) j),
    same as (select o.number from tandem.versions o, sent where o.owner=${owner} and o.session=${session} and o.created=sent.created and (o.number=${version.number}::bigint or (o.tag=sent.tag and o.body::json->>'text'=sent.text)) order by o.number limit 1),
    taken as (select number from tandem.versions where owner=${owner} and session=${session} union select value::int from json_array_elements_text(${JSON.stringify(used)}::json)),
    top as (select 1+coalesce(max(number) filter (where number<${highest}::int),0) as number, count(*)::int as held from taken),
    next as (select min(n) as number from top, generate_series(top.number,top.number+top.held) n where n not in (select number from taken)),
    added as (insert into tandem.versions(owner,session,number,tag,created,body) select ${owner}::text,${session}::text,next.number,sent.tag,sent.created,'{"number":'||next.number||','||${body.slice(1)}::text from sent, next where ${guard} and not exists (select 1 from same) returning number)
    select number from same union all select number from added`
}
// Postgres refuses the \u0000 and lone surrogate escapes JSON.stringify writes for these characters,
// and one such turn would fail every later save. Fix the strings, not the JSON text: a regex on the
// text mistakes an escaped backslash before "u0000" for a NUL (ADR-0013).
// ponytail: tsconfig lib is ES2023, which lacks String#toWellFormed (ES2024, Node 20+); drop the
// cast once lib moves to ES2024.
type WellFormed = { toWellFormed(): string }
export const wellFormedJson = (value: unknown) =>
  JSON.stringify(value, (_, v) =>
    typeof v === 'string' ? (v as unknown as WellFormed).toWellFormed().replaceAll('\0', '\ufffd') : v,
  )
function* chunks(rows: unknown[]) {
  let size = 0,
    items: string[] = []
  for (const row of rows) {
    const data = wellFormedJson(row)
    if (items.length && size + data.length > 420000) {
      yield '[' + items.join(',') + ']'
      items = []
      size = 0
    }
    items.push(data)
    size += data.length
  }
  if (items.length) yield '[' + items.join(',') + ']'
}
/**
 * Everything a person saved, except their locked sessions. `locked` reads only those (ADR-0038).
 * With `id` it reads that one record, locked or not, so the caller checks the lock first.
 */
export async function readWorkspace(db: Database, user: string, locked = false, id?: string) {
  const wanted = id === undefined ? sql`locked=${locked}` : sql`id=${id}`
  const open = sql`session in (select id from tandem.sessions where owner=${user} and ${wanted})`
  const [records, turns, versions] = await db.atomic([
    sql`select id,metadata,revision from tandem.sessions where owner=${user} and ${wanted} and metadata is not null order by updated desc`,
    sql`select session,body from tandem.turns where owner=${user} and ${open} order by seq`,
    sql`select session,body from tandem.versions where owner=${user} and ${open} order by session,number`,
  ])
  const entries = new Map(
    records.map((r) => [
      String(r.id),
      {
        id: r.id,
        revision: r.revision,
        metadata: JSON.parse(String(r.metadata)),
        messages: [] as unknown[],
        versions: [] as unknown[],
      },
    ]),
  )
  for (const row of turns) entries.get(String(row.session))?.messages.push(JSON.parse(String(row.body)))
  for (const row of versions)
    entries.get(String(row.session))?.versions.push(JSON.parse(String(row.body)))
  return [...entries.values()]
}
