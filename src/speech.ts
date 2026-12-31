import { useEffect, useRef, useState } from 'react'
import { recordVoice, voiceWorks } from './voice.ts'

// Speech becomes text on the device (ADR-0058, voice.ts). The browser's own recognition is the way out when that
// can't run or its files don't arrive. TypeScript's DOM types don't include it yet.
type Results = ArrayLike<ArrayLike<{ transcript: string }>>
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { results: Results }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(track?: MediaStreamTrack): void
  stop(): void
  abort(): void
}
type Engine = new () => Recognition
const browser = globalThis as { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine }
const engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
let onDevice = voiceWorks()
export const canRecord = onDevice || !!engine
const LIMIT = 10 // minutes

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
export function record(Engine: Engine, { write, end }: Handlers, track?: MediaStreamTrack, wait = 2000) {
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
  if (track) mic.start(track)
  else mic.start()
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

type Input = Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'label'>
const phone = /iphone|ipad/i
/**
 * macOS can make a nearby iPhone the default microphone. Picks the computer's own instead, if it has one.
 * ponytail: also skips an iPhone chosen on purpose; add a microphone setting if someone asks.
 */
export function ownMicrophone(devices: Input[]) {
  const inputs = devices.filter((d) => d.kind === 'audioinput' && d.label)
  const usual = inputs.find((d) => d.deviceId === 'default') ?? inputs[0]
  if (!usual || !phone.test(usual.label)) return
  const own = inputs.filter((d) => d.deviceId !== 'default' && !phone.test(d.label))
  return (own.find((d) => /built-in|macbook|imac/i.test(d.label)) ?? own[0])?.deviceId
}

/** Browsers that can recognise a chosen microphone. The rest always use the system's default. */
export function takesTrack(agent = globalThis.navigator?.userAgent || '') {
  if (/Android|Mobile/.test(agent)) return false
  const version = (name: string) => Number(new RegExp(name + '/(\\d+)').exec(agent)?.[1])
  return version('Chrome') >= 135 || version('Firefox') >= 160
}

async function openMicrophone(sound: MediaTrackConstraints = {}) {
  const media = navigator.mediaDevices
  const open = (id?: string) =>
    media.getUserMedia({ audio: { ...sound, ...(id ? { deviceId: { exact: id } } : {}) } })
  const known = ownMicrophone(await media.enumerateDevices())
  const stream = await open(known)
  if (known) return stream
  // Names are hidden until the first permission, so that one time the iPhone can only be spotted now.
  const own = ownMicrophone(await media.enumerateDevices())
  if (!own) return stream
  stream.getTracks().forEach((track) => track.stop())
  return open(own)
}

/** Loudness from 0 to 1. */
function meter(stream: MediaStream) {
  const audio = new AudioContext(),
    analyser = audio.createAnalyser()
  analyser.fftSize = 512
  audio.createMediaStreamSource(stream).connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  return {
    read() {
      analyser.getFloatTimeDomainData(samples)
      return Math.min(1, Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) * 4)
    },
    close() {
      void audio.close()
      stream.getTracks().forEach((track) => track.stop())
    },
  }
}

type Take = {
  mic?: Pick<ReturnType<typeof record>, 'stop' | 'drop'> & { level?: () => number }
  timer?: ReturnType<typeof setTimeout>
  sound?: ReturnType<typeof meter>
  heardAt: number
  text?: string
  next?: () => void
}
/** `key` is the session: moving to another one ends the recording. The text comes at the end, in one piece. */
export function useSpeech(key: string, write: (text: string) => void, fail: (problem: string) => void) {
  const current = useRef<Take | null>(null)
  const [state, setState] = useState<'idle' | 'listening' | 'stopping'>('idle')
  const [loading, setLoading] = useState(0)
  const close = () => {
    clearTimeout(current.current?.timer)
    current.current?.sound?.close()
    current.current = null
    setLoading(0)
    setState('idle')
  }
  const drop = () => {
    current.current?.mic?.drop()
    close()
  }
  useEffect(() => drop, [key])
  function stop(next: () => void) {
    const take = current.current
    if (!take) return
    take.next = next
    setState('stopping')
    take.mic?.stop()
  }
  return {
    listening: state !== 'idle',
    stopping: state === 'stopping',
    /** Share of the language files that has arrived, from 0 to 1. 0 when nothing is downloading. */
    loading,
    drop,
    /** Without access to the sound itself, the waveform moves when words arrive. */
    level() {
      const take = current.current
      if (!take) return 0
      return (
        take.mic?.level?.() ??
        take.sound?.read() ??
        (Date.now() - take.heardAt < 300 ? 0.25 + Math.random() * 0.4 : 0)
      )
    },
    async start() {
      if (!canRecord || current.current) return
      const take: Take = (current.current = { heardAt: 0 })
      setState('listening')
      try {
        const handlers = {
          write(text: string) {
            take.heardAt = Date.now()
            take.text = text
          },
          end(problem?: string) {
            if (current.current !== take) return
            const { next, text } = take
            close()
            if (text) write(text)
            if (problem) fail(problem)
            else next?.()
          },
        }
        if (onDevice) {
          const mic = await recordVoice(openMicrophone, {
            ...handlers,
            load: (share) => current.current === take && setLoading(share),
            broken() {
              onDevice = false
              handlers.end(
                engine
                  ? 'Tandem’s voice files didn’t load. Record again to use your browser’s own speech recognition.'
                  : 'Tandem’s voice files didn’t load. Check your connection, then reload and try again.',
              )
            },
          })
          // Discarded, or moved to another session, while the browser was asking.
          if (current.current !== take) return mic.drop()
          take.mic = mic
          take.timer = setTimeout(
            () =>
              stop(() => fail(`Recordings stop after ${LIMIT} minutes. Your words are in the message box.`)),
            LIMIT * 60_000,
          )
        } else {
          let track
          if (takesTrack()) {
            const stream = await openMicrophone()
            take.sound = meter(stream)
            if (current.current !== take) return take.sound.close()
            track = stream.getAudioTracks()[0]
          }
          take.mic = record(engine!, handlers, track)
        }
        if (take.next) take.mic.stop()
      } catch (error) {
        if (current.current !== take) return
        close()
        const code = { NotAllowedError: 'not-allowed', NotFoundError: 'audio-capture' }[(error as Error).name]
        fail(problems[code!] || 'Recording couldn’t start. Try again.')
      }
    },
    stop,
  }
}
