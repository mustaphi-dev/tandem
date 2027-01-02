// Records the microphone and has it turned into text on this device (ADR-0058). The sound stays in the browser.
import { RATE } from './voice-engine.ts'
import { choice, remember } from './remember.ts'

type Open = (sound: MediaTrackConstraints) => Promise<MediaStream>
type Handlers = {
  write: (text: string) => void
  /** Share of the language files that has arrived. 0 when all have. */
  load: (share: number) => void
  end: (problem?: string) => void
  /** The voice files can't be used here. */
  broken: () => void
}
export type Order =
  { type: 'start' | 'ahead'; known: string[] } | { type: 'sound'; sound: Float32Array } | { type: 'stop' }
export type Answer = { take: number } & (
  | { type: 'load'; share: number }
  // A piece of sound was worked through.
  | { type: 'heard' }
  | { type: 'done'; text: string; language?: string }
  | { type: 'broken'; reason: string }
)

export const voiceWorks = () =>
  'AudioWorkletNode' in globalThis && 'DecompressionStream' in globalThis && !!navigator.mediaDevices

const LAST = 'tandem.spoken'
/** After a recording, a slow phone can need long for one piece. Without any sign of work for this long, it is stuck. */
const PATIENCE = 90_000
let worker: Worker | undefined,
  rest: ReturnType<typeof setTimeout> | undefined,
  takes = 0

const start = () => (worker ??= new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' }))
/** The languages the person speaks, as far as we know. */
const known = () => [localStorage.getItem(LAST) ?? [], navigator.languages.map((l) => l.split('-')[0])].flat()

type Connection = { saveData?: boolean; type?: string; effectiveType?: string }
/** 40 MB is too much to take unasked from a phone, or over a connection that is slow or paid by the megabyte. */
export const roomy = (touch: boolean, line: Connection = {}, free = Infinity) =>
  !touch &&
  !line.saveData &&
  line.type !== 'cellular' &&
  (line.effectiveType ?? '4g') === '4g' &&
  free > 500_000_000
/** Downloads the person's language before they first record, so that nobody waits for it. Only if they accepted. */
export async function readyVoice() {
  if (!voiceWorks() || choice() !== 'yes') return
  const { quota = Infinity, usage = 0 } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {}
  const { connection } = navigator as { connection?: Connection }
  if (roomy(matchMedia('(pointer: coarse)').matches, connection, quota - usage))
    start().postMessage({ take: 0, type: 'ahead', known: known() })
}

// TinyASR learned from sound that no filter had changed.
const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

export async function recordVoice(open: Open, { write, load, end, broken }: Handlers) {
  const take = ++takes
  clearTimeout(rest)
  const engine = start()
  const order = (message: Order) =>
    engine.postMessage({ take, ...message }, message.type === 'sound' ? [message.sound.buffer] : [])
  let mic: { close(): void } | undefined,
    loud = 0,
    peak = 0,
    heard = 0,
    filtered = false,
    over = false,
    stopping = false,
    stuck: ReturnType<typeof setTimeout> | undefined

  function hear(sound: Float32Array) {
    let power = 0
    for (const v of sound) {
      power += v * v
      peak = Math.max(peak, Math.abs(v))
    }
    loud = Math.min(1, Math.sqrt(power / sound.length) * 6)
    heard += sound.length
    order({ type: 'sound', sound })
    // Some microphones give only silence without the browser's own filters.
    if (!filtered && heard > 2 * RATE && peak < 0.001) {
      filtered = true
      mic?.close()
      void capture({}).catch(() => {})
    }
  }
  async function capture(sound: MediaTrackConstraints) {
    const stream = await open(sound)
    const audio = new AudioContext()
    mic = {
      close() {
        stream.getTracks().forEach((track) => track.stop())
        if (audio.state !== 'closed') void audio.close()
      },
    }
    if (over) return mic.close()
    await audio.audioWorklet.addModule('/mic.js')
    const node = new AudioWorkletNode(audio, 'mic')
    node.port.onmessage = ({ data }) => over || hear(data)
    audio.createMediaStreamSource(stream).connect(node)
    await audio.resume()
  }
  function close() {
    over = true
    clearTimeout(stuck)
    mic?.close()
    engine.removeEventListener('message', answer)
    engine.removeEventListener('error', fault)
    // The language takes about 120 MB of memory, so it goes when nobody records for a while.
    clearTimeout(rest)
    rest = setTimeout(() => {
      worker?.terminate()
      worker = undefined
    }, 180_000)
  }
  function quit() {
    close()
    clearTimeout(rest)
    engine.terminate()
    worker = undefined
  }
  function fault() {
    quit()
    broken()
  }
  function wait() {
    clearTimeout(stuck)
    stuck = setTimeout(() => {
      quit()
      end('Tandem couldn’t write your words. Record them again.')
    }, PATIENCE)
  }
  function answer({ data }: MessageEvent<Answer>) {
    if (data.take !== take) return
    if (stopping) wait()
    if (data.type === 'heard') return
    if (data.type === 'load') load(data.share)
    else if (data.type === 'broken') {
      console.warn('Voice:', data.reason)
      fault()
    } else {
      close()
      if (data.language) remember(LAST, data.language)
      if (data.text) write(data.text)
      end(data.text ? undefined : 'Didn’t hear anything. Try again.')
    }
  }
  engine.addEventListener('message', answer)
  engine.addEventListener('error', fault)
  order({ type: 'start', known: known() })
  try {
    await capture(raw)
  } catch (error) {
    close()
    throw error
  }
  return {
    level: () => loud,
    stop() {
      if (stopping) return
      stopping = true
      wait()
      // The end of the last word is still on its way.
      setTimeout(() => {
        if (over) return
        over = true
        mic?.close()
        order({ type: 'stop' })
      }, 200)
    },
    drop: close,
  }
}
