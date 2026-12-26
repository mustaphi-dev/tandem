import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'
import type { HomeDraft } from '../home.ts'
import { BrandMark } from './BrandMark'
import { Composer } from './Composer'
import { Workshop } from '../space/Workshop'

const prompts = [
  'What should we work on together?',
  'Ask one model to draft and another to critique.',
  'Compare two approaches to a product launch.',
  'Turn a conversation into a shared brief.',
]
const motionKey = 'tandem.motion'

type Props = { home: HomeDraft; enter: (signup?: boolean) => void }

export function Welcome({ home, enter }: Props) {
  const header = useRef<HTMLElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  useSyncExternalStore(home.subscribe, home.getSnapshot, home.getSnapshot)
  const { signedOut } = home
  const idea = home.session.input
  const [prompt, setPrompt] = useState(0)
  const [focused, setFocused] = useState(false)
  const [paused, setPaused] = useState(() => {
    try {
      return localStorage.getItem(motionKey) === 'off'
    } catch {
      return false
    }
  })
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const motion = !paused && !reduced

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    preference.addEventListener('change', () => setReduced(preference.matches), { signal })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (idea || focused || !motion) return
    const timer = setInterval(() => {
      if (!document.hidden) setPrompt((i) => (i + 1) % prompts.length)
    }, 5200)
    return () => clearInterval(timer)
  }, [idea, focused, motion])

  function toggleMotion() {
    setPaused(!paused)
    try {
      localStorage.setItem(motionKey, paused ? 'on' : 'off')
    } catch {}
  }
  const motionLabel = paused ? 'Play animation' : 'Pause animation'

  return (
    <div className="welcome-inner">
      <header className="welcome-nav" ref={header}>
        <div className="wordmark">
          <BrandMark />
          Tandem
        </div>
        {signedOut && (
          <button type="button" className="welcome-login" onClick={() => enter()}>
            Sign in
          </button>
        )}
        <button type="button" id="resume" onClick={() => enter(signedOut)}>
          {signedOut ? 'Sign up' : 'Open workspace'}
        </button>
      </header>
      <div className="welcome-copy" ref={copy}>
        <h1 id="greeting">
          Think in <em>Tandem.</em>
        </h1>
        <div className="home-box" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
          <Composer store={home} prompt={focused ? undefined : prompts[prompt]} />
        </div>
      </div>
      <div id="toast" role="status" className={home.notice ? 'visible' : ''}>
        {home.notice}
      </div>
      <Workshop header={header} copy={copy} motion={motion} />
      {!reduced && (
        <button
          type="button"
          className="motion"
          onClick={toggleMotion}
          title={motionLabel}
          aria-label={motionLabel}
        >
          {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
        </button>
      )}
    </div>
  )
}
