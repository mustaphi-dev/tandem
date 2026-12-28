import { useEffect, useRef, useState } from 'react'

// The browser's own speech recognition (ADR-0040). TypeScript's DOM types don't include it yet.
type Results = ArrayLike<ArrayLike<{ transcript: string }>>
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { results: Results }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type Engine = new () => Recognition
const browser = globalThis as { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine }
export const engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition

const problems: Record<string, string> = {
  'not-allowed': 'Allow the microphone in your browser to record.',
  'service-not-allowed': 'Speech recognition is turned off in this browser.',
  'audio-capture': 'No microphone found.',
  network: 'Speech recognition couldn’t connect. Try again.',
  'language-not-supported': 'This browser can’t recognise your language.',
}
export const words = (results: Results) =>
  Array.from(results, (result) => result[0].transcript.trim())
    .filter(Boolean)
    .join(' ')

type Handlers = { write: (text: string) => void; end: (problem?: string) => void }
/** Records until stopped or the browser hears silence. `end` runs once, after the last words. */
export function record(Engine: Engine, { write, end }: Handlers, wait = 2000) {
  const mic = new Engine()
  let heard = '',
    problem = '',
    timer: ReturnType<typeof setTimeout> | undefined
  const release = () => {
    clearTimeout(timer)
    mic.onresult = mic.onerror = mic.onend = null
  }
  const finish = () => {
    release()
    end(problem || (heard ? undefined : 'Didn’t hear anything. Try again.'))
  }
  mic.lang = globalThis.navigator?.language || 'en-US'
  // ponytail: Chrome on Android repeats earlier words in continuous mode, so there it ends at the first pause.
  mic.continuous = !/Android/.test(globalThis.navigator?.userAgent || '')
  mic.interimResults = true
  mic.onresult = ({ results }) => write((heard = words(results)))
  mic.onerror = ({ error }) => {
    if (error !== 'no-speech' && error !== 'aborted')
      problem = problems[error] || 'Recording stopped. Try again.'
  }
  mic.onend = finish
  mic.start()
  return {
    /** Waits for the last words, but never longer than `wait`: some browsers skip the end event. */
    stop() {
      timer ??= setTimeout(() => {
        finish()
        mic.abort()
      }, wait)
      mic.stop()
    },
    /** Ends now and ignores anything still being recognised. */
    drop() {
      release()
      mic.abort()
    },
  }
}

/** `key` is the session: moving to another one ends the recording. */
export function useSpeech(key: string, write: (text: string) => void, fail: (problem: string) => void) {
  const mic = useRef<ReturnType<typeof record> | null>(null)
  const after = useRef<(() => void) | null>(null)
  const [listening, setListening] = useState(false)
  const drop = () => {
    mic.current?.drop()
    mic.current = after.current = null
    setListening(false)
  }
  useEffect(() => drop, [key])
  return {
    listening,
    drop,
    start() {
      if (!engine || mic.current) return
      try {
        mic.current = record(engine, {
          write,
          end(problem) {
            const next = after.current
            mic.current = after.current = null
            setListening(false)
            if (problem) fail(problem)
            else next?.()
          },
        })
        setListening(true)
      } catch {
        fail('Recording couldn’t start. Try again.')
      }
    },
    stop(next: () => void) {
      after.current = next
      mic.current?.stop()
    },
  }
}
