import { memo, useEffect, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'
import { typed, typeMs, type HomeDraft } from '../home.ts'
import { Composer } from './Composer'
import { Onlookers, Thread } from './Onlookers'
import { Mark } from '../landing/Mark'
import { reducedMotion, toggleMotion, useMotion } from '../landing/motion.ts'

const prompts = [
  'What should we work on together?',
  'Ask one model to draft and another to critique.',
  'Compare two approaches to a product launch.',
  'Turn a conversation into a shared brief.',
]
const Crew = memo(Onlookers)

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
    <div>
      <div className="welcome-crew">
        <Crew eyes="open" reading={!idle} />
      </div>
      <div
        className="home-box"
        data-theme="dark"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        <Composer store={home} prompt={focused ? undefined : motion ? text + '|' : line} />
      </div>
    </div>
  )
}

type Props = { home: HomeDraft; enter: (signup?: boolean) => void }

export function Welcome({ home, enter }: Props) {
  useSyncExternalStore(home.subscribe, home.getSnapshot, home.getSnapshot)
  const { signedOut } = home
  const motion = useMotion()
  const motionLabel = motion ? 'Pause animation' : 'Play animation'

  return (
    <div className="welcome-inner tandem">
      <header className="welcome-nav">
        <div className="wordmark">
          <Mark />
          Tandem
        </div>
        {signedOut && (
          <button type="button" className="welcome-login" onClick={() => enter()}>
            Sign in
          </button>
        )}
        <button type="button" id="resume" className="button" onClick={() => enter(signedOut)}>
          {signedOut ? 'Sign up' : 'Open workspace'}
        </button>
      </header>
      <div className="welcome-copy">
        <div className="welcome-words">
          <h1 id="greeting" className="title">
            You go first. <span>They’re all ears.</span>
          </h1>
          <Thread
            sent={Math.min(1, home.session.input.trim().length / 60)}
            line="M8 62C66 20 132 30 138 84C143 130 84 134 88 92C94 34 236 24 240 236"
            viewBox="0 0 300 240"
          />
        </div>
        <HomeBox home={home} motion={motion} />
      </div>
      {/* The workspace's dark colours, whatever theme the workspace itself uses. */}
      <div id="toast" data-theme="dark" role="status" className={home.notice ? 'visible' : ''}>
        {home.notice}
      </div>
      {!reducedMotion() && (
        <button
          type="button"
          className="motion"
          onClick={toggleMotion}
          title={motionLabel}
          aria-label={motionLabel}
        >
          {motion ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </button>
      )}
      <a className="welcome-privacy" href="/privacy.html">
        Privacy notice
      </a>
    </div>
  )
}
