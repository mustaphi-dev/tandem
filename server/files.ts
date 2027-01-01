import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { forgetFile, holds, withoutFile, withoutCopies, withoutVersions } from '../core/files.ts'
import type { Session, Turn } from '../core/types.ts'
import { wellFormedJson, type Database } from './database.ts'
import { roleOf } from './sharing.ts'
import { imageKey } from '../core/images.ts'

/**
 * Removes one file from a session for good: its row, every message, Shared context and saved
 * versions, in one transaction (ADR-0028). A guest's delete changes only the messages they sent.
 * Returns the session's new revision.
 */
export async function deleteFile(
  db: Database,
  owner: string,
  session: string,
  user: string,
  id: string,
): Promise<{ revision: string } | 'forbidden' | null> {
  const role = await roleOf(db, owner, session, user)
  if (!role) return null
  const mine = user === owner
  // Written only if the session still holds what was read, as saveDraft does (ADR-0012).
  for (let tries = 0; tries < 3; tries++) {
    const [[record], turns, versions, images] = await db.atomic([
      sql`select metadata,revision from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
      sql`select id,body from tandem.turns where owner=${owner} and session=${session} and position(${id} in body)>0 order by seq`,
      sql`select number,body from tandem.versions where owner=${owner} and session=${session} and position(${id} in body)>0 order by number`,
      sql`select id from tandem.draft_images where owner=${owner} and session=${session} and id=${id}`,
    ])
    if (!record) return null
    const read = String(record.metadata)
    const metadata = JSON.parse(read) as Partial<Session>
    const all = turns
      .map((row) => JSON.parse(String(row.body)) as Turn)
      .filter((turn) => holds(turn, id))
    const holding = mine ? all : all.filter((turn) => turn.byId === user)
    if (!mine && !holding.length) return all.length ? 'forbidden' : null
    // A guest's message can name any ID, so it is no proof of who added the file. Every other copy
    // stays, and then `gone` must not tell open tabs to drop it. A picture that nothing else names
    // came with that message, so it goes too.
    const elsewhere =
      all.length > holding.length ||
      versions.length ||
      JSON.stringify({ ...metadata, gone: undefined }).includes(id)
    if (!holding.length && !elsewhere && !images.length) return null
    // A new revision makes the owner's other tabs reload before they save, so an old copy of the
    // file cannot come back. A guest keeps the revision, or the owner's open tab could not save.
    const revision = mine ? crypto.randomUUID() : String(record.revision)
    const written = JSON.stringify(
      mine || !elsewhere ? forgetFile(metadata, id) : { ...metadata, summary: undefined },
    )
    const guard = sql`exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and revision=${revision} and metadata=${written})`
    const md5 = (rows: { body?: unknown }[]) =>
      createHash('md5').update(rows.map((row) => row.body).join('')).digest('hex')
    // Whether the rows that name the file are still the ones read above.
    const same = (table: string, order: string, rows: { body?: unknown }[]) =>
      sql`(select md5(coalesce(string_agg(body,'' order by ${sql.raw(order)}),'')) from ${sql.raw('tandem.' + table)} where owner=${owner} and session=${session} and position(${id} in body)>0)=${md5(rows)}`
    const [, updated] = await db.atomic([
      // Every save and delete takes this lock, an account deletion too, so after it nothing can change.
      // If a message or a version did since the read above, this starts again.
      sql`select 1 from tandem.sessions where owner=${owner} and id=${session} for update`,
      sql`update tandem.sessions set metadata=${written}, revision=${revision}, updated=${Date.now()}::bigint where owner=${owner} and id=${session} and revision=${String(record.revision)} and metadata=${read} and ${same('turns', 'seq', turns)} and ${same('versions', 'number', versions)} returning id`,
      // A guest's delete can leave the session row as it was, and then the guard holds even if the
      // update above did not run. So each message must also still be the one read above.
      ...holding.map(
        (turn) =>
          sql`update tandem.turns set body=${wellFormedJson(withoutFile(turn, id))} where owner=${owner} and session=${session} and id=${turn.id} and md5(body)=${md5(turns.filter((row) => row.id === turn.id))} and ${guard}`,
      ),
      ...(mine
        ? versions.map(
            (row) =>
              sql`update tandem.versions set body=${wellFormedJson(withoutCopies(JSON.parse(String(row.body)), id))} where owner=${owner} and session=${session} and number=${Number(row.number)}::int and ${guard}`,
          )
        : []),
      ...(mine || !elsewhere
        ? [
            sql`delete from tandem.draft_images where owner=${owner} and session=${session} and id=${id} and ${guard}`,
          ]
        : []),
    ])
    if (updated.length) return { revision }
  }
  throw new Error('File delete lost to concurrent writes')
}

/**
 * Removes one synthesis version for good (ADR-0039). The public page of a synthesis goes with its
 * last version, because nothing would be left to turn it off from. Returns the new revision.
 */
export async function deleteVersion(db: Database, owner: string, session: string, number: number) {
  // Written only if the session still holds what was read, as deleteFile does.
  for (let tries = 0; tries < 3; tries++) {
    const [[record], [version]] = await db.atomic([
      sql`select metadata,revision from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
      sql`select number from tandem.versions where owner=${owner} and session=${session} and number=${number}::int`,
    ])
    if (!record || !version) return null
    const read = String(record.metadata)
    const metadata = JSON.parse(read) as Partial<Session>
    const written = JSON.stringify({
      ...metadata,
      dropped: withoutVersions({ versions: [], dropped: metadata.dropped }, [number]).dropped,
    })
    const revision = crypto.randomUUID()
    const guard = sql`exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and revision=${revision})`
    const [updated] = await db.atomic([
      sql`update tandem.sessions set metadata=${written}, revision=${revision}, updated=${Date.now()}::bigint where owner=${owner} and id=${session} and revision=${String(record.revision)} and metadata=${read} returning id`,
      sql`delete from tandem.versions where owner=${owner} and session=${session} and number=${number}::int and ${guard}`,
      sql`delete from tandem.public_documents where owner=${owner} and session=${session} and ${guard} and not exists (select 1 from tandem.versions where owner=${owner} and session=${session})`,
    ])
    if (updated.length) return { revision }
  }
  throw new Error('Version delete lost to concurrent writes')
}

/**
 * Clears files deleted before #224 from the copies in saved versions and drafts. Counts what it
 * would change, and changes it only when `write` is true. Safe to run again. `left` counts deleted
 * files a guest sent, in the sessions `leftIn`: nothing records who deleted those, and a guest's
 * delete leaves versions alone. `pictures` counts photos that guests deleted while the picture itself
 * was still kept: a message marks them as deleted, and nothing else names them.
 */
export async function clearDeletedFiles(db: Database, write = false) {
  const found = {
    sessions: 0,
    versions: 0,
    drafts: 0,
    pictures: 0,
    left: 0,
    leftIn: [] as string[],
    skipped: 0,
    unreadable: [] as string[],
  }
  const [sessions] = await db.atomic([
    sql`select owner,id from tandem.sessions where metadata is not null order by owner,id`,
  ])
  // One session at a time, so no more than that is in memory.
  for (const { owner, id: session } of sessions) {
    const [[record], turns, versions] = await db.atomic([
      sql`select metadata,revision from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
      sql`select body from tandem.turns where owner=${owner} and session=${session} and position('"attachments"' in body)>0`,
      sql`select number,body from tandem.versions where owner=${owner} and session=${session}`,
    ])
    if (!record) continue
    const read = String(record.metadata)
    let change
    try {
      change = withoutDeleted(String(owner), read, turns, versions)
    } catch {
      // Its error could quote what people wrote, so only the session is named.
      found.unreadable.push(owner + '/' + session)
      continue
    }
    const { old, draft, left } = change
    found.left += left
    if (left) found.leftIn.push(owner + '/' + session)
    if (!old.length && !draft) continue
    if (write) {
      // A new revision makes open tabs reload, as deleting a file does.
      const revision = crypto.randomUUID()
      const guard = sql`exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and revision=${revision})`
      const [updated] = await db.atomic([
        sql`update tandem.sessions set metadata=${draft || read}, revision=${revision} where owner=${owner} and id=${session} and revision=${String(record.revision)} and metadata=${read} returning id`,
        ...old.map(
          (v) =>
            sql`update tandem.versions set body=${v.body} where owner=${owner} and session=${session} and number=${v.number}::int and body=${v.read} and ${guard}`,
        ),
      ])
      if (!updated.length) {
        // Saved by its owner at that moment. The next run takes it.
        found.skipped++
        continue
      }
    }
    found.sessions++
    found.versions += old.length
    if (draft) found.drafts++
  }
  const mark = sql`'"kind":"deleted","id":"' || i.id || '"'`
  const turns = sql`select 1 from tandem.turns t where t.owner=i.owner and t.session=i.session`
  const [pictures] = await db.atomic([
    sql`${sql.raw(write ? 'delete' : 'select i.id')} from tandem.draft_images i where exists (${turns} and position(${mark} in t.body)>0) and not exists (${turns} and position(i.id in replace(t.body,${mark},''))>0) and not exists (select 1 from tandem.versions v where v.owner=i.owner and v.session=i.session and position(i.id in v.body)>0) and not exists (select 1 from tandem.sessions s where s.owner=i.owner and s.id=i.session and position(i.id in s.metadata)>0) ${sql.raw(write ? 'returning i.id' : '')}`,
  ])
  found.pictures = pictures.length
  return found
}
type Row = Record<string, unknown>
/** What a session's draft and versions look like without the files its owner deleted. */
function withoutDeleted(owner: string, read: string, turns: Row[], versions: Row[]) {
  const metadata = JSON.parse(read) as Partial<Session>
  const deleted = new Set(metadata.gone)
  const guests = new Set<string>()
  // A file that is still somewhere was not deleted, whatever a message says.
  const live = new Set(Object.keys(metadata.images || {}))
  for (const file of [...(metadata.context?.files || []), ...(metadata.attachments || [])]) live.add(file.id)
  for (const row of turns) {
    const turn = JSON.parse(String(row.body)) as Turn
    for (const file of turn.attachments || [])
      if (file.kind !== 'deleted') live.add(file.id)
      else {
        // Only a person's own message is proof: a guest can send one in a model's name.
        if (turn.author === 'You') deleted.add(file.id)
        // `gone` holds what guests deleted too, so a guest's mark counts under any name.
        if (turn.byId && turn.byId !== owner) guests.add(file.id)
      }
  }
  const gone = [...deleted].filter((id) => imageKey.test(id) && !live.has(id))
  const without = (text: string, ids: string[]) => {
    const before = JSON.parse(text)
    const after = ids.filter((id) => text.includes(id)).reduce(withoutCopies, before)
    return JSON.stringify(after) === JSON.stringify(before) ? null : after
  }
  const clear = gone.filter((id) => !guests.has(id))
  const draft = without(read, clear)
  return {
    old: versions.flatMap((row) => {
      const text = String(row.body)
      const body = without(text, clear)
      return body ? [{ number: Number(row.number), read: text, body: wellFormedJson(body) }] : []
    }),
    draft: draft && JSON.stringify(draft),
    left: gone.filter(
      (id) =>
        guests.has(id) && [read, ...versions.map((row) => String(row.body))].some((text) => without(text, [id])),
    ).length,
  }
}
