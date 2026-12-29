import { sql } from 'drizzle-orm'
import { forgetFile, withoutFile, withoutCopies, withoutVersions } from '../core/files.ts'
import { imageKey } from '../core/images.ts'
import type { Session, Turn } from '../core/types.ts'
import { wellFormedJson, type Database } from './database.ts'
import { roleOf } from './sharing.ts'

/**
 * Removes one file from a session for good: its row, every message, Shared context and saved
 * versions, in one transaction (ADR-0028). Returns the session's new revision.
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
      sql`select id,body from tandem.turns where owner=${owner} and session=${session} and position(${id} in body)>0`,
      sql`select number,body from tandem.versions where owner=${owner} and session=${session} and position(${id} in body)>0`,
      sql`select id from tandem.draft_images where owner=${owner} and session=${session} and id=${id}`,
    ])
    if (!record) return null
    const read = String(record.metadata)
    const metadata = JSON.parse(read) as Partial<Session>
    const holding = turns
      .map((row) => JSON.parse(String(row.body)) as Turn)
      .filter((turn) => turn.attachments?.some((a) => a.id === id && a.kind !== 'deleted'))
    if (!mine && (!holding.length || holding.some((turn) => turn.byId !== user)))
      return holding.length ? 'forbidden' : null
    const known =
      holding.length ||
      versions.length ||
      images.length ||
      metadata.context?.files?.some((a) => a.id === id)
    if (!known) return null
    // A new revision makes the owner's other tabs reload before they save, so an old copy of the
    // file cannot come back. A guest keeps the revision, or the owner's open tab could not save.
    const revision = mine ? crypto.randomUUID() : String(record.revision)
    const written = JSON.stringify(forgetFile(metadata, id))
    const guard = sql`exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and revision=${revision} and metadata=${written})`
    const [updated] = await db.atomic([
      sql`update tandem.sessions set metadata=${written}, revision=${revision}, updated=${Date.now()}::bigint where owner=${owner} and id=${session} and revision=${String(record.revision)} and metadata=${read} returning id`,
      ...holding.map(
        (turn) =>
          sql`update tandem.turns set body=${wellFormedJson(withoutFile(turn, id))} where owner=${owner} and session=${session} and id=${turn.id} and ${guard}`,
      ),
      ...(mine
        ? versions.map(
            (row) =>
              sql`update tandem.versions set body=${wellFormedJson(withoutCopies(JSON.parse(String(row.body)), id))} where owner=${owner} and session=${session} and number=${Number(row.number)}::int and ${guard}`,
          )
        : []),
      ...(mine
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
 * would change, and changes it only when `write` is true. Safe to run again.
 */
export async function clearDeletedFiles(db: Database, write = false) {
  const found = { sessions: 0, versions: 0, drafts: 0, skipped: 0 }
  const [sessions] = await db.atomic([
    sql`select owner,id from tandem.sessions where metadata is not null order by owner,id`,
  ])
  // One session at a time, so no more than that is in memory.
  for (const { owner, id: session } of sessions) {
    const [[record], turns, versions] = await db.atomic([
      sql`select metadata,revision from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
      sql`select body from tandem.turns where owner=${owner} and session=${session} and position('"deleted"' in body)>0`,
      sql`select number,body from tandem.versions where owner=${owner} and session=${session}`,
    ])
    if (!record) continue
    const read = String(record.metadata)
    const metadata = JSON.parse(read) as Partial<Session>
    const ids = new Set(metadata.gone)
    const guests = new Set<string>()
    for (const row of turns) {
      const turn = JSON.parse(String(row.body)) as Turn
      for (const file of turn.attachments || [])
        if (file.kind === 'deleted') {
          ids.add(file.id)
          // A guest's delete leaves saved versions alone (ADR-0028).
          if (turn.byId && turn.byId !== owner) guests.add(file.id)
        }
    }
    // Still in Shared context, so it is in use.
    for (const file of metadata.context?.files || []) guests.add(file.id)
    const clear = [...ids].filter((id) => imageKey.test(id) && !guests.has(id))
    const without = (text: string) => {
      const old = JSON.parse(text)
      const next = clear.filter((id) => text.includes(id)).reduce(withoutCopies, old)
      return JSON.stringify(next) === JSON.stringify(old) ? null : wellFormedJson(next)
    }
    const old = versions.flatMap((row) => {
      const body = without(String(row.body))
      return body ? [{ number: Number(row.number), read: String(row.body), body }] : []
    })
    const draft = without(read)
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
  return found
}
