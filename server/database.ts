import { pgSchema, text, bigint, PgDialect, type PgDatabase } from 'drizzle-orm/pg-core'
import { eq, and, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { imageKey, imageMime } from '../core/images.ts'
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
export async function writeRecord(db: Database, user: string, id: string, patch: Patch) {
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
    update = sql`coalesce((select '{' || string_agg(to_json(key)::text || ':' || value::text, ',') || ${tail} from json_each(regexp_replace(${sessions.metadata}, '\\\\u(0000|[dD][89a-fA-F][0-9a-fA-F]{2})', '\\\\ufffd', 'g')::json) where key in ('team','roles','lead','target')), ${rest})`
  }
  // The CAS and dependent writes execute in one transaction. The random
  // revision guards every statement, including deletes from a stale tab.
  const first = expected
    ? db.orm
        .update(sessions)
        .set({ revision: token, metadata: update, updated: now })
        .where(and(eq(sessions.owner, user), eq(sessions.id, id), eq(sessions.revision, expected)))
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
      // Ids come from the client. Only the format it generates reaches ::json (#115).
      const keep = JSON.stringify(Object.keys(images).filter((key) => imageKey.test(key)))
      queries.push(
        sql`delete from tandem.draft_images where owner=${user} and session=${id} and id not in (select json_array_elements_text(${keep}::json)) and ${guard}`,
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
    for (const part of chunks(patch.versions))
      queries.push(
        sql`insert into tandem.versions(owner,session,number,tag,created,body) select ${user}::text,${id}::text,(t.value->>'number')::int,t.value->>'tag',(t.value->>'time')::numeric::bigint,t.value::text from json_array_elements(${part}::json) as t(value) where ${guard}`,
      )
  }
  const [result] = await db.atomic(queries)
  return result.length ? token : null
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
/** Everything a person saved, except their locked sessions. `locked` reads only those (ADR-0038). */
export async function readWorkspace(db: Database, user: string, locked = false) {
  const open = sql`session in (select id from tandem.sessions where owner=${user} and locked=${locked})`
  const [records, turns, versions] = await db.atomic([
    sql`select id,metadata,revision from tandem.sessions where owner=${user} and locked=${locked} and metadata is not null order by updated desc`,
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
