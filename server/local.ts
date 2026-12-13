import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { postgres } from './postgres.ts'
// The development server stores its OpenRouter encryption key under .local/.
function developmentSecret() {
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const file = '.local/secret'
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600, flag: 'wx' })
  return readFileSync(file, 'utf8').trim()
}
export async function localRuntime() {
  return {
    owner: 'local',
    secret: process.env.TANDEM_KEY || developmentSecret(),
    display: 'Local workspace',
    db: await postgres(),
  }
}
