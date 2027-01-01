// Holds TinyASR (ADR-0058), so the page stays smooth while it listens.
import { createEngine } from './voice-engine.ts'
import { files, folder, pack } from './voice-files.ts'
import { listen } from './voice-listener.ts'
import type { Answer, Order } from './voice.ts'

type Load = (share: number) => void
const open = () => globalThis.caches?.open('tandem-voice').catch(() => undefined)

const underway = new Map<string, { file: Promise<Uint8Array<ArrayBuffer>>; load?: Load }>()
/** Someone who discards a recording and starts again gets the download that is already on its way. */
function get(name: string, load?: Load) {
  let now = underway.get(name)
  if (!now) {
    const file = fetchFile(name, (share) => underway.get(name)?.load?.(share))
    underway.set(name, (now = { file }))
    void file.catch(() => {}).then(() => underway.delete(name))
  }
  if (load) now.load = load
  return now.file
}
/** From this browser's store, or from Tandem the first time. */
async function fetchFile(name: string, load: Load) {
  const address = new URL(folder + name, location.origin).href
  const store = await open()
  let response = await store?.match(address)
  if (!response) {
    response = await fetch(address)
    // A host may answer a missing file with the app's own page.
    if (!response.ok || !response.body || response.headers.get('content-type')?.includes('html'))
      throw new Error(name + ' did not load')
    const parts: Uint8Array<ArrayBuffer>[] = []
    let arrived = 0
    const reader = response.body.getReader()
    for (let part; !(part = await reader.read()).done;) {
      parts.push(part.value)
      arrived += part.value.length
      load(Math.min(1, arrived / files[name][0]))
    }
    response = new Response(new Blob(parts))
    // A full disk or a private window: it works, and downloads again next time.
    await store?.put(address, response.clone()).catch((error) => console.warn('Voice: not kept:', error))
  }
  const data = new Uint8Array(await response.arrayBuffer())
  // The browser has already unpacked it if the server said it was packed.
  if (data[0] !== 0x1f || data[1] !== 0x8b) return data
  const plain = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(plain).arrayBuffer())
}

/** Puts what a first recording needs in this browser's store. Without a store there is nothing to gain. */
async function fetchAhead(known: string[]) {
  const store = await open()
  if (!store) return
  const { file } = pack(known.find((l) => pack(l)) ?? 'en')!
  for (const name of ['tinyasr-relaxed.wasm', 'silero_vad.onnx.gz', 'tinylid.bin.gz', file])
    if (!(await store.match(new URL(folder + name, location.origin).href))) await get(name)
}

async function prepare() {
  const wasm = async () => {
    const fast = await get('tinyasr-relaxed.wasm')
    return WebAssembly.validate(fast) ? fast : get('tinyasr.wasm')
  }
  const [code, vad, detector] = await Promise.all([wasm(), get('silero_vad.onnx.gz'), get('tinylid.bin.gz')])
  // Files of an older version.
  const store = await open()
  for (const { url } of (await store?.keys()) ?? []) if (!url.includes(folder)) await store!.delete(url)
  return createEngine(code, vad, detector)
}

let engine: ReturnType<typeof prepare> | undefined
let recording: Promise<ReturnType<typeof listen>> | undefined
let current = 0

addEventListener('message', async ({ data }: MessageEvent<{ take: number } & Order>) => {
  // A recording tries again by itself, and says so when it can't.
  if (data.type === 'ahead') return void fetchAhead(data.known).catch(() => {})
  const { take } = data
  const answer = (message: Omit<Answer, 'take'> & Record<string, unknown>) =>
    postMessage({ take, ...message })
  try {
    if (data.type === 'start') {
      current = take
      const { known } = data
      recording = (engine ??= prepare()).then((e) =>
        listen(
          e,
          async (file) => {
            const pack = await get(file, (share) => answer({ type: 'load', share }))
            answer({ type: 'load', share: 0 })
            return pack
          },
          { known, live: () => take === current },
        ),
      )
      await recording
    } else if (take === current && recording) {
      const now = await recording
      if (take !== current) return
      if (data.type === 'sound') {
        await now.hear(data.sound)
        answer({ type: 'heard' })
      } else answer({ type: 'done', ...(await now.stop()) })
    }
  } catch (error) {
    // A discarded recording ends here too, and a newer one may be running (#326).
    if (take !== current) return
    answer({ type: 'broken', reason: String(error) })
    recording = undefined
  }
})
