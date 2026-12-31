// TinyASR in WebAssembly (ADR-0058): speech at 16 kHz in, text out. No browser API here, so tests run it in Node.
type Exports = Record<string, (...args: number[]) => number> & { memory: WebAssembly.Memory }
type Word = { text: string; join?: boolean }
type Event = { type: string; words?: Word[]; open?: Word[]; tail?: Word[] }

export const RATE = 16000
const join = (words: Word[]) =>
  words.reduce((text, w) => text + (text && !w.join && !text.endsWith('\n') ? ' ' : '') + w.text, '')

export function createEngine(wasm: BufferSource, vad: Uint8Array, detector: Uint8Array) {
  const x = new WebAssembly.Instance(new WebAssembly.Module(wasm), {
    env: { now: () => performance.now() / 1000 },
  }).exports as unknown as Exports
  // The memory moves when it grows, so every access takes a new view of it.
  const bytes = () => new Uint8Array(x.memory.buffer)
  function read(at: number) {
    if (!at) return ''
    const all = bytes()
    return new TextDecoder().decode(all.slice(at, all.indexOf(0, at)))
  }
  /** Copies data in for one call. */
  function lend<T>(data: Uint8Array, use: (at: number, length: number) => T) {
    const at = x.tinyasr_alloc(data.length)
    bytes().set(data, at)
    try {
      return use(at, data.length)
    } finally {
      x.tinyasr_dealloc(at, data.length)
    }
  }
  const lendText = <T>(text: string, use: (at: number) => T) =>
    lend(new TextEncoder().encode(text + '\0'), use)
  const lendSound = <T>(sound: Float32Array, use: (at: number) => T) =>
    lend(new Uint8Array(sound.buffer, sound.byteOffset, sound.byteLength), use)
  /** Runs a call that returns 0 and a reason when it fails. */
  function made(call: (error: number, size: number) => number) {
    return lend(new Uint8Array(512), (error, size) => {
      const result = call(error, size)
      if (!result) throw new Error(read(error) || 'TinyASR failed')
      return result
    })
  }

  const lid = lend(detector, (at, length) => x.tinylid_load(at, length))
  if (!lid) throw new Error('The language detector is damaged')
  lend(vad, (at, length) => x.tinylid_set_vad(lid, at, length))
  const known = Array.from({ length: x.tinylid_num_languages(lid) }, (_, i) =>
    read(x.tinylid_language(lid, i)),
  )

  let model = 0,
    session = 0,
    done: Word[] = [],
    open: Word[] = []
  function end() {
    if (session) x.tinyasr_session_free(session)
    session = 0
  }
  function take(at: number) {
    for (const event of JSON.parse(read(at) || '[]') as Event[]) {
      if (event.type === 'commit') done.push(...event.words!)
      else if (event.type === 'replace') done = event.words!
      else if (event.type !== 'partial') continue
      open = event.type === 'partial' ? [...event.open!, ...event.tail!] : []
    }
    return join([...done, ...open])
  }
  return {
    known,
    /** Only the speech in a recording, without pauses and noise. */
    speech(sound: Float32Array) {
      return lendSound(sound, (at) =>
        lendSound(new Float32Array(sound.length), (out) => {
          const n = Math.max(0, Number(x.tinylid_speech(lid, at, sound.length, out)))
          return new Float32Array(x.memory.buffer, out, n).slice()
        }),
      )
    },
    /** Languages by how likely they are, likeliest first. */
    detect(speech: Float32Array) {
      return lendSound(speech, (at) =>
        lendSound(new Float32Array(known.length), (out) => {
          if (x.tinylid_predict(lid, at, speech.length, RATE, 0, out)) return []
          return Array.from(new Float32Array(x.memory.buffer, out, known.length), (p, i) => ({
            language: known[i],
            p,
          })).sort((a, b) => b.p - a.p)
        }),
      )
    },
    /** Replaces the language files in use: two at once would take 240 MB. */
    load(pack: Uint8Array) {
      end()
      x.tinyasr_free(model)
      model = 0
      model = made((error, size) =>
        lend(pack, (at, length) => lend(vad, (v, n) => x.tinyasr_load(at, length, v, n, error, size))),
      )
    },
    // The 1 is "low CPU": the same words in half the time, which phones need.
    start(code: string) {
      end()
      done = []
      open = []
      session = made((error, size) =>
        lendText(code, (at) => x.tinyasr_session_new(model, at, x.tinyasr_clock(), 0, 1, error, size)),
      )
    },
    push: (sound: Float32Array) =>
      lendSound(sound, (at) => take(x.tinyasr_session_push(session, at, sound.length))),
    finish() {
      const text = take(x.tinyasr_session_finish(session))
      end()
      return text
    },
  }
}
