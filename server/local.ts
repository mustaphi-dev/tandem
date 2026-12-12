import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { database } from './database.ts'
export function sqlite(path = ':memory:') {
  const sqlite = new DatabaseSync(path)
  sqlite.exec(
    'PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)',
  )
  for (const file of readdirSync('drizzle')
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    if (sqlite.prepare('SELECT name FROM migrations WHERE name=?').get(file)) continue
    sqlite.exec('BEGIN IMMEDIATE')
    try {
      sqlite.exec(readFileSync('drizzle/' + file, 'utf8'))
      sqlite.prepare('INSERT INTO migrations VALUES(?)').run(file)
      sqlite.exec('COMMIT')
    } catch (e) {
      sqlite.exec('ROLLBACK')
      throw e
    }
  }
  return database(
    async (sql, params, method) => {
      const statement = sqlite.prepare(sql)
      if (method === 'run') {
        statement.run(...params)
        return { rows: [] }
      }
      statement.setReturnArrays(true)
      return { rows: statement.all(...params) as unknown as unknown[][] }
    },
    async (queries) => {
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        const result = queries.map(({ sql, params }) =>
          sqlite.prepare(sql).all(...(params as (string | number | null)[])),
        )
        sqlite.exec('COMMIT')
        return result
      } catch (e) {
        sqlite.exec('ROLLBACK')
        throw e
      }
    },
  )
}
export function localRuntime() {
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const file = '.local/secret'
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600, flag: 'wx' })
  return {
    owner: 'local',
    secret: readFileSync(file, 'utf8').trim(),
    display: 'Local workspace',
    db: sqlite('.local/tandem.sqlite'),
  }
}
