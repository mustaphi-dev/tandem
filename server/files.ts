import { sql } from 'drizzle-orm'
import { forgetFile, holds, withoutFile, withoutCopies, withoutVersions } from '../core/files.ts'
import type { Session, Turn } from '../core/types.ts'
import { wellFormedJson, type Database } from './database.ts'
import { roleOf } from './sharing.ts'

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
      sql`select id,body from tandem.turns where owner=${owner} and session=${session} and position(${id} in body)>0`,
      sql`select number,body from tandem.versions where owner=${owner} and session=${session} and position(${id} in body)>0`,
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
    // stays, and then `gone` must not tell open tabs to drop it.
    const elsewhere =
      all.length > holding.length ||
      versions.length ||
      images.length ||
      JSON.stringify({ ...metadata, gone: undefined }).includes(id)
    if (!holding.length && !elsewhere) return null
    // A new revision makes the owner's other tabs reload before they save, so an old copy of the
    // file cannot come back. A guest keeps the revision, or the owner's open tab could not save.
    const revision = mine ? crypto.randomUUID() : String(record.revision)
    const written = JSON.stringify(
      mine || !elsewhere ? forgetFile(metadata, id) : { ...metadata, summary: undefined },
    )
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
