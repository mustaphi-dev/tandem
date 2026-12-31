import { RATE, type createEngine } from './voice-engine.ts'
import { pack } from './voice-files.ts'

export type Guess = { language: string; p: number }
type Engine = Pick<
  ReturnType<typeof createEngine>,
  'speech' | 'detect' | 'load' | 'start' | 'push' | 'finish'
>

// After this many seconds of speech, a language counts when the detector is this sure (TinyASR's own values).
// Later checks hear more, and can still correct an earlier one.
const checks = [
  [1, 0.85],
  [2, 0.75],
  [5, 0.6],
  [10, 0.6],
  [20, 0.6],
]
/** Languages with a file, likeliest first. The person's own languages count four times: an accent can mislead. */
export function weigh(guesses: Guess[], own: string[]): Guess[] {
  const all = guesses.map((g) => ({ ...g, p: g.p * (own.includes(g.language.split('-')[0]) ? 4 : 1) }))
  const total = all.reduce((sum, g) => sum + g.p, 0)
  return all
    .filter((g) => pack(g.language))
    .map((g) => ({ ...g, p: g.p / total }))
    .sort((a, b) => b.p - a.p)
}

function together(chunks: Float32Array[]) {
  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const chunk of chunks) {
    all.set(chunk, at)
    at += chunk.length
  }
  return all
}

/**
 * One recording. The sound waits here until the language is known and its file is loaded, so nobody waits to speak.
 * `last` is the language of the recording before: it starts at once, and changes if the detector hears another.
 */
export function listen(
  engine: Engine,
  fetchPack: (file: string) => Promise<Uint8Array>,
  {
    own,
    last,
    write,
    live,
  }: { own: string[]; last?: string; write: (text: string) => void; live: () => boolean },
) {
  let chunks: Float32Array[] = [],
    length = 0,
    language = '',
    sure = false,
    check = 0,
    looked = 0,
    fed = 0,
    ended = false,
    text = '',
    work = Promise.resolve()

  async function use(next: string) {
    if (next === language) return
    const { file, code } = pack(next)!
    await open(file)
    engine.start(code)
    language = next
    fed = 0
  }
  async function open(file: string) {
    if (loaded.get(engine) === file) return
    const data = await fetchPack(file)
    // Another recording may have started meanwhile, and it has the engine now.
    if (!live()) throw new Error('Over')
    loaded.delete(engine)
    engine.load(data)
    loaded.set(engine, file)
  }
  function look(final: boolean) {
    if (check >= checks.length) return
    // Pauses don't count, so a check may need several looks. Each look hears everything again: not more than 2 a second.
    if (!final && (length < checks[check][0] * RATE || length - looked < RATE / 2)) return
    looked = length
    const speech = engine.speech(together(chunks))
    while (check < checks.length && speech.length >= checks[check][0] * RATE) {
      const [seconds, needed] = checks[check++]
      const best = weigh(engine.detect(speech.slice(0, seconds * RATE)), own)[0]
      if (best?.p >= (sure ? 0.8 : needed)) {
        sure = true
        return best.language
      }
      if (seconds === 5 && !language) return best?.language
    }
    // Someone who pauses this long is still heard, in the language so far.
    if (length > 90 * RATE) check = checks.length
    else if (!final) return
    if (sure || !speech.length) return
    // Less than half a second says too little about the language.
    const best =
      speech.length < RATE / 2 ? undefined : weigh(engine.detect(speech.slice(0, 30 * RATE)), own)[0]
    if (best && (!language || best.p >= 0.4)) return best.language
    return language || own.find((l) => pack(l)) || 'en'
  }
  async function step() {
    if (last && pack(last) && !language) await use(last)
    const heard = look(ended)
    if (heard) await use(heard)
    if (!language) return
    // Everything that arrived while a file was loading is in here too.
    while (fed < chunks.length) text = engine.push(chunks[fed++])
    if (check >= checks.length) {
      chunks = []
      fed = 0
    }
  }
  const run = (task: () => Promise<void>) => (work = work.then(() => (live() ? task() : undefined)))
  return {
    hear(chunk: Float32Array) {
      chunks.push(chunk)
      length += chunk.length
      return run(async () => {
        const before = text
        await step()
        if (text !== before) write(text)
      })
    },
    async stop() {
      await run(async () => {
        ended = true
        await step()
        if (language) text = engine.finish()
      })
      return { text, language: sure ? language : undefined }
    },
  }
}
const loaded = new WeakMap<Engine, string>()
