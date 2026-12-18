import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { createDatabaseConnector } from '@aws-amplifygen3/db-js'
import { database } from './database.ts'
// Bigint columns hold millisecond timestamps, which fit in a double.
pg.types.setTypeParser(pg.types.builtins.INT8, Number)
// db-js finds the local stack through AMPLIFY_BACKEND_URL and a deployed
// branch through its relay; both log in as the admin role, which RLS does not filter.
export async function postgres() {
  const pool = new pg.Pool({ ...(await createDatabaseConnector().pgConfig()), max: 5 })
  // pg discards a disconnected idle client. An unhandled pool error would also exit Node.
  pool.on('error', (error) => console.error('Tandem idle database connection lost', error.name))
  return database(drizzle({ client: pool }), async (queries) => {
    const client = await pool.connect()
    try {
      await client.query('begin')
      const rows = []
      for (const { sql, params } of queries) rows.push((await client.query(sql, params)).rows)
      await client.query('commit')
      return rows
    } catch (e) {
      await client.query('rollback').catch(() => {})
      throw e
    } finally {
      client.release()
    }
  })
}
