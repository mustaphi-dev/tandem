// Fetches the TinyASR files (ADR-0058) into public/voice and checks each one. The deploy build runs it.
// For local work, name the languages you need: node scripts/voice-files.ts en-ru-uk fr-de
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { files, folder, origin } from '../src/voice-files.ts'

const wanted = process.argv.slice(2)
const names = Object.keys(files).filter(
  (name) => !wanted.length || !name.endsWith('.tzf.gz') || wanted.includes(name.replace('.tzf.gz', '')),
)
const target = new URL('../public' + folder, import.meta.url)
const right = (name: string, data: Uint8Array) =>
  createHash('sha256').update(data).digest('hex') === files[name][1]

async function get(name: string) {
  const path = new URL(name, target)
  const kept = await readFile(path).catch(() => null)
  if (kept && right(name, kept)) return
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(origin(name), { signal: AbortSignal.timeout(120_000) })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const data = new Uint8Array(await response.arrayBuffer())
      if (!right(name, data)) throw new Error('its SHA-256 is not the pinned one')
      return await writeFile(path, data)
    } catch (error) {
      if (attempt === 3) throw new Error(`${name}: ${(error as Error).message}`)
    }
  }
}

await mkdir(target, { recursive: true })
const queue = [...names]
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let name; (name = queue.shift());) await get(name)
  }),
)
console.log(names.length + ' voice files ready')
