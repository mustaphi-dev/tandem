import { drizzle, type RemoteCallback } from 'drizzle-orm/sqlite-proxy'
import { sqliteTable, text, integer, SQLiteSyncDialect } from 'drizzle-orm/sqlite-core'
import { eq, and, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { imageKey, imageMime } from '../core/images.ts'
const owner = () => text('owner').notNull()
const sessions = sqliteTable('sessions', {
  owner: owner(),
  id: text('id').notNull(),
  revision: text('revision').notNull(),
  metadata: text('metadata'),
  updated: integer('updated').notNull(),
})
export const accounts = sqliteTable('accounts', {
  owner: owner(),
  id: text('id').notNull(),
  sealed: text('sealed').notNull(),
})
export const challenges = sqliteTable('challenges', {
  owner: owner(),
  state: text('state').notNull(),
  account: text('account').notNull(),
  verifier: text('verifier').notNull(),
  expires: integer('expires').notNull(),
})
type Query = { sql: string; params: unknown[] }
type Batch = (queries: Query[]) => Promise<Record<string, unknown>[][]>
const dialect = new SQLiteSyncDialect()
export function database(query: RemoteCallback, batch: Batch) {
  const orm = drizzle(query)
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
export async function writeRecord(db: Database, user: string, id: string, patch: Patch) {
  const token = crypto.randomUUID(),
    now = Date.now(),
    expected = patch.revision
  const metadata = patch.metadata && JSON.stringify(patch.metadata)
  const match = and(eq(sessions.owner, user), eq(sessions.id, id), eq(sessions.revision, token))
  // The CAS and dependent writes execute in one SQLite transaction. The random
  // revision guards every statement, including deletes from a stale tab.
  const first = expected
    ? db.orm
        .update(sessions)
        .set({ revision: token, metadata, updated: now })
        .where(and(eq(sessions.owner, user), eq(sessions.id, id), eq(sessions.revision, expected)))
        .returning({ revision: sessions.revision })
    : db.orm
        .insert(sessions)
        .values({ owner: user, id, revision: token, metadata, updated: now })
        .onConflictDoNothing()
        .returning({ revision: sessions.revision })
  const guard = sql`exists (select 1 from sessions where ${match})`
  const queries: SQL[] = [first.getSQL()]
  if (!metadata) {
    for (const table of ['turns', 'versions', 'draft_images'])
      queries.push(
        sql`delete from ${sql.identifier(table)} where owner=${user} and session=${id} and ${guard}`,
      )
  } else {
    // A file and the draft that references it commit under the same revision guard.
    const images = patch.metadata?.images
    if (images && typeof images === 'object') {
      const keep = JSON.stringify(Object.keys(images))
      queries.push(
        sql`delete from draft_images where owner=${user} and session=${id} and id not in (select value from json_each(${keep})) and ${guard}`,
      )
      for (const [key, data] of Object.entries(patch.uploads || {})) {
        if (Object.hasOwn(images, key))
          queries.push(
            sql`insert into draft_images(owner,session,id,data) select ${user},${id},${key},${data} where ${guard} on conflict do nothing`,
          )
      }
    }
    // json_each keeps bulk imports within SQLite's bound parameter limit.
    for (const part of chunks(patch.messages))
      queries.push(
        sql`insert into turns(owner,session,id,body) select ${user},${id},json_extract(value,'$.id'),value from json_each(${part}) where ${guard} on conflict do nothing`,
      )
    for (const part of chunks(patch.versions))
      queries.push(
        sql`insert into versions(owner,session,number,tag,created,body) select ${user},${id},json_extract(value,'$.number'),json_extract(value,'$.tag'),json_extract(value,'$.time'),value from json_each(${part}) where ${guard}`,
      )
  }
  const [result] = await db.atomic(queries)
  return result.length ? token : null
}
function* chunks(rows: unknown[]) {
  let size = 0,
    items: string[] = []
  for (const row of rows) {
    const data = JSON.stringify(row)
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
export async function readWorkspace(db: Database, user: string) {
  const [records, turns, versions] = await db.atomic([
    sql`select id,metadata,revision from sessions where owner=${user} and metadata is not null order by updated desc`,
    sql`select session,body from turns where owner=${user} order by rowid`,
    sql`select session,body from versions where owner=${user} order by session,number`,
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
