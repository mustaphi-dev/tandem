import { sql } from 'drizzle-orm'
import type { Database } from './database.ts'
import { notDeleted } from './tombstone.ts'

// ponytail: per-process cache. Each server instance writes at most once per user per day;
// several instances each writing once is still cheap. Cleared when the day changes.
let cached = ''
const seen = new Set<string>()

// Records `today` (YYYY-MM-DD, UTC) as the owner's last visit, for the retention rule
// in ADR-0005. The date only moves forward, and a deleted account gets none.
export async function recordVisit(db: Database, owner: string, today: string) {
  if (cached !== today) {
    cached = today
    seen.clear()
  }
  if (seen.has(owner)) return
  seen.add(owner)
  try {
    await db.atomic([
      sql`insert into tandem.last_visit (owner, day)
          select ${owner}::text, ${today}::date where ${notDeleted(owner)}
          on conflict (owner) do update set day = excluded.day
          where tandem.last_visit.day < excluded.day`,
    ])
  } catch (error) {
    seen.delete(owner)
    throw error
  }
}
