import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'
import { typed, typeMs, type HomeDraft } from '../home.ts'
import { BrandMark } from './BrandMark'
import { Composer } from './Composer'
import { Workshop } from '../space/Workshop'
import { remember } from '../remember.ts'

const prompts = [
  'What should we work on together?',
  'Ask one model to draft and another to critique.',
  'Compare two approaches to a product launch.',
  'Turn a conversation into a shared brief.',
]
const motionKey = 'tandem.motion'

// On its own so that each typed letter redraws only the message box.
function HomeBox({ home, motion }: { home: HomeDraft; motion: boolean }) {
  const [tick, setTick] = useState(0)
  const [focused, setFocused] = useState(false)
  const idle = !home.session.input && !focused
  useEffect(() => {
    if (!idle || !motion) return
    const timer = setInterval(() => {
      if (!document.hidden) setTick((i) => i + 1)
    }, typeMs)
    return () => clearInterval(timer)
  }, [idle, motion])
  const { line, text } = typed(prompts, tick)
  return (
    <div className="home-box" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <Composer store={home} prompt={focused ? undefined : motion ? text + '|' : line} />
    </div>
  )
}

type Props = { home: HomeDraft; enter: (signup?: boolean) => void }

export function Welcome({ home, enter }: Props) {
  const header = useRef<HTMLElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  useSyncExternalStore(home.subscribe, home.getSnapshot, home.getSnapshot)
  const { signedOut } = home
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

  function toggleMotion() {
    setPaused(!paused)
    remember(motionKey, paused ? 'on' : 'off')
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
        <HomeBox home={home} motion={motion} />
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
      <a className="welcome-privacy" href="/privacy.html">
        Privacy notice
      </a>
    </div>
  )
}
