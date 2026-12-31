import { RATE, type createEngine } from './voice-engine.ts'
import { pack } from './voice-files.ts'

export type Guess = { language: string; p: number }
type Engine = Pick<
  ReturnType<typeof createEngine>,
  'speech' | 'detect' | 'load' | 'start' | 'push' | 'finish'
>

// The language is looked at after this many seconds of speech, and when the person stops.
const checks = [1, 2, 4, 7, 12, 20]
const among = (own: string[], language: string) =>
  own.includes(language) || own.includes(language.split('-')[0])
/** Languages with a file, likeliest first. The person's own languages count twice: an accent can mislead. */
export function weigh(guesses: Guess[], own: string[]): Guess[] {
  const all = guesses.map((g) => ({ ...g, p: g.p * (among(own, g.language) ? 2 : 1) }))
  const total = all.reduce((sum, g) => sum + g.p, 0)
  return all
    .filter((g) => pack(g.language))
    .map((g) => ({ ...g, p: g.p / total }))
    .sort((a, b) => b.p - a.p)
}

/**
 * The language to write in. The detector always names one, and for a word or two it is often a wrong one: "hello"
 * came out in Assamese. So a short recording stays in a language the person is known to speak, and a new one needs
 * more speech.
 */
export function choose(guesses: Guess[], seconds: number, known: string[], now: string) {
  const heard = weigh(guesses, known)[0]
  if (heard?.p >= (seconds < 2 ? 2 : seconds < 4 ? 0.9 : 0.5)) return heard.language
  const familiar = guesses.filter((g) => among(known, g.language))
  const best = weigh(familiar, known)[0]
  return best?.p >= 0.7 ? best.language : now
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
 * `known` are the languages the person speaks, the latest first. That one starts at once, and changes if another is heard.
 */
export function listen(
  engine: Engine,
  fetchPack: (file: string) => Promise<Uint8Array>,
  { known, write, live }: { known: string[]; write: (text: string) => void; live: () => boolean },
) {
  let chunks: Float32Array[] = [],
    length = 0,
    language = '',
    sure = '',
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
    if (!final && (length < checks[check] * RATE || length - looked < RATE / 2)) return
    looked = length
    const speech = engine.speech(together(chunks))
    const seconds = speech.length / RATE
    if (final || seconds >= checks[check]) {
      while (checks[check] <= seconds) check++
      // Less than half a second says nothing about the language.
      if (seconds < 0.5) return
      const guesses = engine.detect(speech.slice(0, 30 * RATE))
      const next = choose(guesses, seconds, known, language)
      // Only a language that was heard clearly is one the person is known to speak.
      sure = seconds >= 7 && guesses[0]?.language === next ? next : ''
      return next
    }
    // Someone who pauses this long is still heard, in the language so far.
    if (length > 90 * RATE) check = checks.length
  }
  async function step() {
    if (!language) await use(known.find((l) => pack(l)) ?? 'en')
    const heard = look(ended)
    if (heard) await use(heard)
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
        // It hears the end of a short recording as someone trailing off: "Hello..."
        if (language) text = engine.finish().replace(/\.{3}$/, '.')
      })
      return { text, language: sure || undefined }
    },
  }
}
const loaded = new WeakMap<Engine, string>()
