// Records the microphone and has it turned into text on this device (ADR-0058). The sound stays in the browser.
import { RATE } from './voice-engine.ts'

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
  { type: 'start'; own: string[]; last?: string } | { type: 'sound'; sound: Float32Array } | { type: 'stop' }
export type Answer = { take: number } & (
  | { type: 'text'; text: string }
  | { type: 'load'; share: number }
  | { type: 'done'; text: string; language?: string }
  | { type: 'broken'; reason: string }
)

export const voiceWorks = () =>
  'AudioWorkletNode' in globalThis && 'DecompressionStream' in globalThis && !!navigator.mediaDevices

const LAST = 'tandem.voice'
let worker: Worker | undefined,
  rest: ReturnType<typeof setTimeout> | undefined,
  takes = 0

// TinyASR learned from sound that no filter had changed.
const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

export async function recordVoice(open: Open, { write, load, end, broken }: Handlers) {
  const take = ++takes
  clearTimeout(rest)
  worker ??= new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' })
  const engine = worker
  const order = (message: Order) =>
    engine.postMessage({ take, ...message }, message.type === 'sound' ? [message.sound.buffer] : [])
  let mic: { close(): void } | undefined,
    loud = 0,
    peak = 0,
    heard = 0,
    filtered = false,
    over = false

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
  function fault() {
    close()
    clearTimeout(rest)
    engine.terminate()
    worker = undefined
    broken()
  }
  function answer({ data }: MessageEvent<Answer>) {
    if (data.take !== take) return
    if (data.type === 'text') write(data.text)
    else if (data.type === 'load') load(data.share)
    else if (data.type === 'broken') {
      console.warn('Voice:', data.reason)
      fault()
    } else {
      close()
      if (data.language) localStorage.setItem(LAST, data.language)
      if (data.text) write(data.text)
      end(data.text ? undefined : 'Didn’t hear anything. Try again.')
    }
  }
  engine.addEventListener('message', answer)
  engine.addEventListener('error', fault)
  order({
    type: 'start',
    own: [...new Set(navigator.languages.map((l) => l.split('-')[0]))],
    last: localStorage.getItem(LAST) || undefined,
  })
  try {
    await capture(raw)
  } catch (error) {
    close()
    throw error
  }
  let stopping = false
  return {
    level: () => loud,
    stop() {
      if (stopping) return
      stopping = true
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
