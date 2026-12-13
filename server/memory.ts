import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { database } from './database.ts'
// An in-process Postgres with the app's migrations, for tests.
export async function memoryDatabase() {
  const client = new PGlite()
  for (const file of readdirSync('migrations').filter((f) => f.endsWith('.sql')).sort())
    await client.exec(readFileSync('migrations/' + file, 'utf8'))
  return database(drizzle({ client }), (queries) =>
    client.transaction(async (tx) => {
      const rows = []
      for (const { sql, params } of queries) rows.push((await tx.query(sql, params)).rows)
      return rows as Record<string, unknown>[][]
    }),
  )
}
