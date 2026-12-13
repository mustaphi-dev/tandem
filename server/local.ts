import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { postgres } from './postgres.ts'
import { identifier } from './identity.ts'
// The development server stores its OpenRouter encryption key under .local/.
function developmentSecret() {
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const file = '.local/secret'
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600, flag: 'wx' })
  return readFileSync(file, 'utf8').trim()
}
export async function localRuntime() {
  const runtime = { secret: process.env.TANDEM_KEY || developmentSecret(), db: await postgres() }
  const identify = identifier()
  return async (request: Request) => ({ ...runtime, ...(await identify(request)) })
}
